<?php

namespace App\Services;

use App\Models\DeviceAccessGrant;
use App\Models\RewardRedemption;
use App\Models\UniFiSyncLog;
use App\Models\User;
use App\Models\UserDevice;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class WifiAccessService
{
    /**
     * How long UniFi may honor an access after its recorded end: it counts whole minutes, rounded up,
     * from the moment it receives the request.
     */
    private const UNIFI_OVERRUN_MINUTES = 2;

    public function __construct(private readonly UniFiService $unifiService) {}

    public function activeRedemptionFor(User $user): ?RewardRedemption
    {
        return RewardRedemption::query()
            ->where('user_id', $user->id)
            ->where('status', 'fulfilled')
            ->where('unifi_sync_status', 'synced')
            ->where('access_expires_at', '>', now())
            ->whereHas('reward', fn ($query) => $query->where('type', 'wifi'))
            ->orderByDesc('access_expires_at')
            ->first();
    }

    /**
     * When Wi-Fi access must end: the purchased end, or the start of the next ban if it comes first.
     *
     * Null while a ban is in effect.
     */
    public function accessEndFor(User $user, RewardRedemption $redemption): ?Carbon
    {
        if ($user->isTemporarilyBanned()) {
            return null;
        }

        $nextBan = $user->nextBan();

        return $nextBan !== null && $nextBan->starts_at->lt($redemption->access_expires_at)
            ? $nextBan->starts_at
            : $redemption->access_expires_at;
    }

    /**
     * Authorize one approved device for the remaining duration of a teen's Wi-Fi redemption.
     *
     * UniFi ends the access by itself, so the duration stops at the start of the next ban.
     * The authorization row is a persistent snapshot so it remains auditable after a device is removed.
     * Set $evenIfSynced when UniFi no longer honors an access that is recorded as synced.
     */
    public function authorizeDeviceForRedemption(UserDevice $device, RewardRedemption $redemption, string $source, bool $evenIfSynced = false): bool
    {
        return DB::transaction(function () use ($device, $redemption, $source, $evenIfSynced): bool {
            $user = User::query()->lockForUpdate()->findOrFail($redemption->user_id);
            $lockedDevice = UserDevice::query()->lockForUpdate()->findOrFail($device->id);
            $lockedRedemption = RewardRedemption::query()->lockForUpdate()->findOrFail($redemption->id);

            if ($lockedDevice->user_id !== $user->id || ! $lockedDevice->isActive() || $lockedRedemption->user_id !== $user->id) {
                return false;
            }

            $expiresAt = $this->accessEndFor($user, $lockedRedemption);
            if ($expiresAt === null || $expiresAt->isPast()) {
                return false;
            }

            $grant = DeviceAccessGrant::query()
                ->where('reward_redemption_id', $lockedRedemption->id)
                ->where('mac_address', $lockedDevice->mac_address)
                ->lockForUpdate()
                ->first();

            if (! $evenIfSynced && $grant?->status === 'synced' && $grant->access_expires_at->equalTo($expiresAt)) {
                return true;
            }

            $previousExpiresAt = $grant?->authorized_at === null ? null : $grant->access_expires_at;
            $previousRevokedAt = $grant?->status === 'revoked' ? $grant->revoked_at : null;
            $grant ??= new DeviceAccessGrant;
            $grant->fill([
                'user_id' => $user->id,
                'reward_redemption_id' => $lockedRedemption->id,
                'device_id' => $lockedDevice->id,
                'mac_address' => $lockedDevice->mac_address,
                'device_name' => $lockedDevice->name,
                'reward_name' => $lockedRedemption->reward?->name,
                'source' => $source,
                'status' => 'pending',
                'access_expires_at' => $expiresAt,
                'revoked_at' => null,
                'error_message' => null,
            ]);
            $grant->save();

            $remainingMinutes = now()->diffInSeconds($expiresAt, false) / 60;
            $endsWithBan = $expiresAt->lt($lockedRedemption->access_expires_at);
            $minutes = max(1, (int) ($endsWithBan ? floor($remainingMinutes) : ceil($remainingMinutes)));
            try {
                $this->unifiService->authorizeDeviceForDuration(
                    $lockedDevice->mac_address,
                    $minutes,
                    $lockedDevice->bandwidth_limit
                );

                $grant->update([
                    'status' => 'synced',
                    'authorized_at' => now(),
                    'error_message' => null,
                ]);

                UniFiSyncLog::query()->create([
                    'redemption_id' => $lockedRedemption->id,
                    'status' => 'success',
                    'api_response' => [
                        'device_mac' => $lockedDevice->mac_address,
                        'duration_minutes' => $minutes,
                        'source' => $source,
                    ],
                ]);

                return true;
            } catch (\Throwable $exception) {
                $errorMessage = Str::limit($exception->getMessage(), 2000);
                // UniFi leaves the device as it was: recording the new end would hide the failure from the next attempt.
                $grant->update([
                    'status' => $previousRevokedAt === null ? 'failed' : 'revoked',
                    'revoked_at' => $previousRevokedAt,
                    'access_expires_at' => $previousExpiresAt ?? $expiresAt,
                    'error_message' => $errorMessage,
                ]);

                UniFiSyncLog::query()->create([
                    'redemption_id' => $lockedRedemption->id,
                    'status' => 'failure',
                    'error_message' => $errorMessage,
                ]);

                return false;
            }
        });
    }

    /**
     * End the access of a device now, even if it is offline.
     *
     * @throws \Exception
     */
    public function revokeDevice(string $macAddress): void
    {
        if (! $this->unifiService->unauthorizeGuest($macAddress)) {
            throw new \RuntimeException('UniFi did not confirm guest access revocation.');
        }

        $this->openGrantsFor($macAddress)->update(['status' => 'revoked', 'revoked_at' => now()]);
    }

    /**
     * Grants that UniFi may still honor, even shortly after their recorded end. A failed change leaves the previous authorization in place.
     *
     * @return Builder<DeviceAccessGrant>
     */
    public function openGrantsFor(string $macAddress): Builder
    {
        return DeviceAccessGrant::query()
            ->where('mac_address', $macAddress)
            ->whereNotNull('authorized_at')
            ->where('status', '!=', 'revoked')
            ->where('access_expires_at', '>', now()->subMinutes(self::UNIFI_OVERRUN_MINUTES));
    }
}
