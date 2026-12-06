<?php

namespace App\Console\Commands;

use App\Models\TeenBan;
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
            ->with('user')
            ->each(function (TeenBan $ban) use ($unifiService): void {
                $errors = [];
                $devices = UserDevice::query()->where('user_id', $ban->user_id)->where('status', 'active')->get();
                foreach ($devices as $device) {
                    try {
                        $unifiService->unauthorizeGuest($device->mac_address);
                    } catch (\Throwable $exception) {
                        $errors[] = $device->mac_address.': '.Str::limit($exception->getMessage(), 500);
                    }
                }

                $ban->update([
                    'wifi_revoke_attempted_at' => now(),
                    'wifi_revoke_status' => $errors === [] ? 'synced' : 'failed',
                    'wifi_revoke_error' => $errors === [] ? null : implode("\n", $errors),
                ]);
            });

        return self::SUCCESS;
    }
}
