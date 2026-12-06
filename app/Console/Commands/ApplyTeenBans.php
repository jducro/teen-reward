<?php

namespace App\Console\Commands;

use App\Models\RewardRedemption;
use App\Models\TeenBan;
use App\Models\TeenBanWifiRevocation;
use App\Models\UserDevice;
use App\Services\UniFiService;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

class ApplyTeenBans extends Command
{
    protected $signature = 'teens:apply-bans';

    protected $description = 'Revoke UniFi guest access when a teen ban starts';

    public function handle(UniFiService $unifiService): int
    {
        TeenBan::query()
            ->whereNull('cancelled_at')
            ->where('starts_at', '<=', now())
            ->where('ends_at', '>', now())
            ->where(function ($query): void {
                $query->whereNull('wifi_revoke_status')->orWhere('wifi_revoke_status', '!=', 'synced');
            })
            ->where(function ($query): void {
                $query->whereDoesntHave('wifiRevocations')
                    ->orWhereHas('wifiRevocations', fn ($revocations) => $revocations->where('status', '!=', 'synced')->where('attempts', '<', 5));
            })
            ->chunkById(100, function ($bans) use ($unifiService): void {
                foreach ($bans as $ban) {
                    $devices = UserDevice::query()->where('user_id', $ban->user_id)->where('status', 'active')->get();
                    foreach ($devices as $device) {
                        $revocation = TeenBanWifiRevocation::query()->firstOrCreate(
                            ['teen_ban_id' => $ban->id, 'mac_address' => $device->mac_address],
                            ['status' => 'pending']
                        );
                        if ($revocation->status === 'synced' || $revocation->attempts >= 5) {
                            continue;
                        }

                        $revocation->increment('attempts');
                        try {
                            if ($unifiService->getConnectedClient($device->mac_address) === null) {
                                $revocation->update(['status' => 'synced', 'error_message' => null]);

                                continue;
                            }

                            $unifiService->unauthorizeGuest($device->mac_address);
                            $revocation->update(['status' => 'synced', 'error_message' => null]);
                        } catch (\Throwable $exception) {
                            $revocation->update([
                                'status' => 'failed',
                                'error_message' => Str::limit($exception->getMessage(), 500),
                            ]);
                        }
                    }

                    $vouchers = RewardRedemption::query()
                        ->where('user_id', $ban->user_id)
                        ->whereNotNull('voucher_code')
                        ->where('voucher_expires_at', '>', now())
                        ->whereHas('reward', fn ($query) => $query->where('type', 'wifi'))
                        ->get();
                    foreach ($vouchers as $redemption) {
                        $revocation = TeenBanWifiRevocation::query()->firstOrCreate(
                            ['teen_ban_id' => $ban->id, 'mac_address' => 'voucher:'.$redemption->id],
                            ['status' => 'pending']
                        );
                        if ($revocation->status === 'synced' || $revocation->attempts >= 5) {
                            continue;
                        }

                        $revocation->increment('attempts');
                        try {
                            $unifiService->revokeVoucher($redemption->voucher_code);
                            $revocation->update(['status' => 'synced', 'error_message' => null]);
                        } catch (\Throwable $exception) {
                            $revocation->update([
                                'status' => 'failed',
                                'error_message' => Str::limit($exception->getMessage(), 500),
                            ]);
                        }
                    }

                    $hasFailedRevocations = TeenBanWifiRevocation::query()
                        ->where('teen_ban_id', $ban->id)
                        ->where('status', 'failed')
                        ->exists();
                    $failedMacs = TeenBanWifiRevocation::query()
                        ->where('teen_ban_id', $ban->id)
                        ->where('status', 'failed')
                        ->pluck('mac_address')
                        ->all();

                    $ban->update([
                        'wifi_revoke_attempted_at' => now(),
                        'wifi_revoke_status' => $hasFailedRevocations ? 'failed' : 'synced',
                        'wifi_revoke_error' => $failedMacs === [] ? null : implode(', ', $failedMacs),
                    ]);
                }
            });

        return self::SUCCESS;
    }
}
