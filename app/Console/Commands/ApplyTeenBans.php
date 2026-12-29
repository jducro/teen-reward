<?php

namespace App\Console\Commands;

use App\Models\TeenBan;
use App\Services\TeenBanWifiService;
use Illuminate\Console\Command;

class ApplyTeenBans extends Command
{
    protected $signature = 'teens:apply-bans';

    protected $description = 'Revoke UniFi guest access when a teen ban starts';

    public function handle(TeenBanWifiService $banWifiService): int
    {
        TeenBan::query()
            ->whereNull('cancelled_at')
            ->where('starts_at', '<=', now())
            ->where('ends_at', '>', now())
            ->chunkById(100, function ($bans) use ($banWifiService): void {
                foreach ($bans as $ban) {
                    $banWifiService->revokeAccess($ban);
                }
            });

        return self::SUCCESS;
    }
}
