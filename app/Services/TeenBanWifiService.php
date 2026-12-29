<?php

namespace App\Services;

use App\Models\DeviceAccessGrant;
use App\Models\RewardRedemption;
use App\Models\TeenBan;
use App\Models\TeenBanWifiRevocation;
use App\Models\User;
use App\Models\UserDevice;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

class TeenBanWifiService
{
    private const MAX_REVOCATION_ATTEMPTS = 5;

    public function __construct(
        private readonly UniFiService $unifiService,
        private readonly WifiAccessService $wifiAccessService,
    ) {}

    /**
     * Align the Wi-Fi access already granted to a teen with their bans, after one was saved or cancelled.
     *
     * Access that would run into a ban is shortened, or revoked when the device cannot be reached: the
     * portal then grants the right duration. Access that a ban no longer cuts gets its time back.
     *
     * Only a failure to shorten is recorded on the ban: a failed extension never leaves access during a ban.
     */
    public function syncAccess(TeenBan $ban): TeenBanWifiOutcome
    {
        $teen = User::query()->findOrFail($ban->user_id);
        $redemption = $this->wifiAccessService->activeRedemptionFor($teen);
        if ($redemption === null) {
            return TeenBanWifiOutcome::UpToDate;
        }

        $accessEndsAt = $this->wifiAccessService->accessEndFor($teen, $redemption);
        $devicesToShorten = new Collection;
        $devicesToExtend = new Collection;
        foreach ($this->devicesWithGrantedAccess($teen) as $device) {
            $grantedUntil = $this->openGrantsFor($device->mac_address)->max('access_expires_at');
            $grantedUntil = $grantedUntil === null ? null : Carbon::parse($grantedUntil);

            if ($grantedUntil !== null && ($accessEndsAt === null || $grantedUntil->gt($accessEndsAt))) {
                $devicesToShorten->push($device);
            } elseif ($accessEndsAt !== null && ($grantedUntil === null || $grantedUntil->lt($accessEndsAt))) {
                $devicesToExtend->push($device);
            }
        }

        if ($devicesToShorten->isEmpty() && $devicesToExtend->isEmpty()) {
            return TeenBanWifiOutcome::UpToDate;
        }

        $connectionError = $this->connectionError();
        $isEveryDeviceExtended = true;
        foreach ($devicesToExtend as $device) {
            if ($connectionError !== null || ! $this->wifiAccessService->authorizeDeviceForRedemption($device, $redemption, 'ban_change')) {
                $isEveryDeviceExtended = false;
            }
        }
        $extensionOutcome = $isEveryDeviceExtended ? TeenBanWifiOutcome::UpToDate : TeenBanWifiOutcome::ExtensionFailed;

        if ($devicesToShorten->isEmpty()) {
            return $extensionOutcome;
        }

        $failures = [];
        foreach ($devicesToShorten as $device) {
            $error = $connectionError ?? $this->shortenAccess($device, $redemption, $accessEndsAt);
            if ($error !== null) {
                $failures[] = $device->mac_address.': '.$error;
            }
        }
        $this->recordOutcome($ban, $failures);

        return $failures === [] ? $extensionOutcome : TeenBanWifiOutcome::ShorteningFailed;
    }

    /**
     * Try again after a failure, whether the ban is still ahead or already in effect.
     */
    public function retry(TeenBan $ban): TeenBanWifiOutcome
    {
        if ($ban->isActive()) {
            $connectionError = $this->connectionError();
            if ($connectionError !== null) {
                $this->recordOutcome($ban, [$connectionError]);

                return TeenBanWifiOutcome::ShorteningFailed;
            }

            $ban->wifiRevocations()->where('status', 'failed')->delete();

            return $this->revokeAccess($ban) ? TeenBanWifiOutcome::UpToDate : TeenBanWifiOutcome::ShorteningFailed;
        }

        $outcome = $this->syncAccess($ban);
        if ($outcome !== TeenBanWifiOutcome::ShorteningFailed) {
            $this->recordOutcome($ban, []);
        }

        return $outcome;
    }

    /**
     * Revoke the devices and vouchers of a teen whose ban is in effect.
     */
    public function revokeAccess(TeenBan $ban): bool
    {
        $devices = UserDevice::query()->where('user_id', $ban->user_id)->where('status', 'active')->get();
        foreach ($devices as $device) {
            $this->attemptRevocation($ban, $device->mac_address, function () use ($device): void {
                $this->revokeDevice($device->mac_address);
            });
        }

        $vouchers = RewardRedemption::query()
            ->where('user_id', $ban->user_id)
            ->whereNotNull('voucher_code')
            ->where('voucher_expires_at', '>', now())
            ->whereHas('reward', fn ($query) => $query->where('type', 'wifi'))
            ->get();
        foreach ($vouchers as $redemption) {
            $this->attemptRevocation($ban, 'voucher:'.$redemption->id, function () use ($redemption): void {
                if (! $this->unifiService->revokeVoucher($redemption->voucher_code)) {
                    throw new \RuntimeException('UniFi did not confirm voucher revocation.');
                }
            });
        }

        $failures = $ban->wifiRevocations()
            ->where('status', 'failed')
            ->get(['mac_address', 'error_message'])
            ->map(fn (TeenBanWifiRevocation $revocation): string => $revocation->mac_address.': '.($revocation->error_message ?? 'Revocation failed'))
            ->all();
        $this->recordOutcome($ban, $failures);

        return $failures === [];
    }

    /**
     * @param  \Closure(): void  $revoke
     */
    private function attemptRevocation(TeenBan $ban, string $target, \Closure $revoke): void
    {
        $revocation = TeenBanWifiRevocation::query()->firstOrCreate(
            ['teen_ban_id' => $ban->id, 'mac_address' => $target],
            ['status' => 'pending']
        );
        if ($revocation->status === 'synced' || $revocation->attempts >= self::MAX_REVOCATION_ATTEMPTS) {
            return;
        }

        $revocation->increment('attempts');
        try {
            $revoke();
            $revocation->update(['status' => 'synced', 'error_message' => null]);
        } catch (\Throwable $exception) {
            $revocation->update([
                'status' => 'failed',
                'error_message' => Str::limit($exception->getMessage(), 500),
            ]);
        }
    }

    /**
     * @return string|null The error, when the device may keep its access.
     */
    private function shortenAccess(UserDevice $device, RewardRedemption $redemption, ?Carbon $accessEndsAt): ?string
    {
        if ($accessEndsAt !== null && $this->wifiAccessService->authorizeDeviceForRedemption($device, $redemption, 'ban_change')) {
            $this->openGrantsFor($device->mac_address)
                ->where('access_expires_at', '>', $accessEndsAt)
                ->update(['access_expires_at' => $accessEndsAt]);

            return null;
        }

        try {
            $this->revokeDevice($device->mac_address);

            return null;
        } catch (\Throwable $exception) {
            return Str::limit($exception->getMessage(), 500);
        }
    }

    /**
     * @throws \Exception
     */
    private function revokeDevice(string $macAddress): void
    {
        if (! $this->unifiService->unauthorizeGuest($macAddress)) {
            throw new \RuntimeException('UniFi did not confirm guest access revocation.');
        }

        $this->openGrantsFor($macAddress)->update(['status' => 'revoked', 'revoked_at' => now()]);
    }

    /**
     * Check UniFi once, so that an unreachable controller does not cost one timeout per device.
     */
    private function connectionError(): ?string
    {
        try {
            $this->unifiService->isHealthy();

            return null;
        } catch (\Throwable $exception) {
            return Str::limit($exception->getMessage(), 500);
        }
    }

    /**
     * Active devices that UniFi authorized at least once for a purchase that is still running.
     *
     * @return Collection<int, UserDevice>
     */
    private function devicesWithGrantedAccess(User $teen): Collection
    {
        return UserDevice::query()
            ->where('user_id', $teen->id)
            ->where('status', 'active')
            ->whereHas('accessGrants', fn (Builder $query) => $query
                ->whereNotNull('authorized_at')
                ->whereHas('redemption', fn (Builder $query) => $query->where('access_expires_at', '>', now())))
            ->orderBy('id')
            ->get();
    }

    /**
     * Grants that UniFi may still honor. A failed change leaves the previous authorization in place.
     *
     * @return Builder<DeviceAccessGrant>
     */
    private function openGrantsFor(string $macAddress): Builder
    {
        return DeviceAccessGrant::query()
            ->where('mac_address', $macAddress)
            ->whereNotNull('authorized_at')
            ->where('status', '!=', 'revoked')
            ->where('access_expires_at', '>', now());
    }

    /**
     * @param  array<int, string>  $failures
     */
    private function recordOutcome(TeenBan $ban, array $failures): void
    {
        $ban->update([
            'wifi_revoke_attempted_at' => now(),
            'wifi_revoke_status' => $failures === [] ? 'synced' : 'failed',
            'wifi_revoke_error' => $failures === [] ? null : implode("\n", $failures),
        ]);
    }
}
