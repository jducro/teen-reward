<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Chore;
use App\Models\ChoreClaim;
use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\TeenBan;
use App\Models\User;
use App\Models\UserDevice;
use App\Services\ClaimService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AppBootstrapController extends Controller
{
    public function __invoke(Request $request, ClaimService $claimService): JsonResponse
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'csrfToken' => csrf_token(),
                'user' => null,
                'teens' => [],
            ]);
        }

        $chores = $user->role === 'parent'
            ? Chore::query()
                ->latest()
                ->get()
            : Chore::query()
                ->where('active', true)
                ->latest()
                ->get();

        $claims = $user->role === 'parent'
            ? ChoreClaim::query()
                ->where('status', 'pending')
                ->with(['chore', 'user'])
                ->latest()
                ->get()
            : ChoreClaim::query()
                ->where('user_id', $user->id)
                ->with('chore')
                ->latest()
                ->get();

        $redemptions = $user->role === 'parent'
            ? RewardRedemption::query()
                ->with(['reward', 'user'])
                ->latest()
                ->get()
            : RewardRedemption::query()
                ->where('user_id', $user->id)
                ->with('reward')
                ->latest()
                ->get();

        $teens = $user->role === 'parent'
            ? User::query()
                ->where('role', 'teen')
                ->orderBy('name')
                ->orderBy('id')
                ->with(['bans' => fn ($query) => $query->whereNull('cancelled_at')->where('ends_at', '>', now())->orderBy('starts_at')->limit(1)])
                ->get()
            : User::query()->whereKey([])->get();

        /** @var Collection<int, UserDevice> $devices */
        $devices = UserDevice::query()
            ->when($user->role === 'parent', fn ($query) => $query->where('status', 'pending_approval')->with('user'))
            ->when($user->role === 'teen', fn ($query) => $query->where('user_id', $user->id))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        $availableChoresByTeen = [];
        if ($user->role === 'parent') {
            foreach ($teens as $teen) {
                $availableChoresByTeen[$teen->id] = $this->getAvailableChores($chores, $teen, $claimService);
            }
        }

        $now = Carbon::now();
        $userTimezone = (string) config('app.user_timezone', 'Europe/Paris');

        return response()->json([
            'csrfToken' => csrf_token(),
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'pointsBalance' => $user->points_balance,
            ],
            'passkeys' => $user->passkeys()->orderBy('id')->get(['id', 'name', 'last_used_at'])->map(fn ($passkey) => [
                'id' => $passkey->id,
                'name' => $passkey->name,
                'lastUsedAt' => optional($passkey->last_used_at)->toIso8601String(),
            ])->values(),
            'stats' => [
                'availableChores' => $chores->count(),
                'pendingClaims' => $claims->where('status', 'pending')->count(),
                'rewardsRedeemed' => $redemptions->where('status', 'fulfilled')->count(),
            ],
            'teens' => $teens->map(fn (User $teen) => [
                'id' => $teen->id,
                'name' => $teen->name,
                'email' => $teen->email,
                'pointsBalance' => $teen->points_balance,
                'ban' => $teen->bans->map(function (TeenBan $ban) use ($userTimezone): array {
                    $startsAt = $ban->starts_at->copy()->setTimezone($userTimezone);
                    $endsAt = $ban->ends_at->copy()->setTimezone($userTimezone);

                    return [
                        'id' => $ban->id,
                        'startsAt' => $startsAt->format('Y-m-d\\TH:i'),
                        'endsAt' => $endsAt->format('Y-m-d\\TH:i'),
                        'startsAtIso' => $startsAt->toIso8601String(),
                        'endsAtIso' => $endsAt->toIso8601String(),
                        'timeZone' => $userTimezone,
                        'active' => $ban->isActive(),
                        'revokeStatus' => $ban->wifi_revoke_status,
                    ];
                })->first(),
            ])->values(),
            'devices' => $devices->map(fn (UserDevice $device) => [
                'id' => $device->id,
                'macAddress' => $device->mac_address,
                'name' => $device->name,
                'status' => $device->status,
                'createdAt' => optional($device->created_at)->toIso8601String(),
                'user' => $device->relationLoaded('user') && $device->user
                    ? ['id' => $device->user->id, 'name' => $device->user->name]
                    : null,
            ])->values(),
            'availableChoresByTeen' => $availableChoresByTeen,
            'chores' => $chores->map(fn (Chore $chore) => [
                'id' => $chore->id,
                'title' => $chore->title,
                'description' => $chore->description,
                'pointsValue' => $chore->points_value,
                'category' => $chore->category,
                'emoji' => $chore->emoji,
                'recurrenceType' => $chore->recurrence_type,
                'recurrenceInterval' => $chore->recurrence_interval,
                'recurrenceUnit' => $chore->recurrence_unit,
                'active' => (bool) $chore->active,
                'currentClaimStatus' => $user->role === 'teen'
                    ? $claimService->currentClaimStatus($chore, $claims, $now)
                    : null,
                'createdAt' => optional($chore->created_at)->toIso8601String(),
            ])->values(),
            'claims' => $claims->map(fn (ChoreClaim $claim) => [
                'id' => $claim->id,
                'status' => $claim->status,
                'periodStart' => optional($claim->period_start)->toDateString(),
                'pointsAwarded' => $claim->points_awarded,
                'createdAt' => optional($claim->created_at)->toIso8601String(),
                'chore' => $claim->relationLoaded('chore')
                    ? [
                        'id' => $claim->chore->id,
                        'title' => $claim->chore->title,
                        'pointsValue' => $claim->chore->points_value,
                        'emoji' => $claim->chore->emoji,
                    ]
                    : null,
                'user' => $claim->relationLoaded('user')
                    ? [
                        'id' => $claim->user->id,
                        'name' => $claim->user->name,
                    ]
                    : null,
            ])->values(),
            'claimHistory' => ChoreClaim::query()
                ->when($user->role !== 'parent', fn ($query) => $query->where('user_id', $user->id))
                ->with($user->role === 'parent' ? ['chore', 'user'] : ['chore'])
                ->latest()
                ->get()
                ->map(fn (ChoreClaim $claim) => [
                    'id' => $claim->id,
                    'status' => $claim->status,
                    'periodStart' => optional($claim->period_start)->toDateString(),
                    'pointsAwarded' => $claim->points_awarded,
                    'createdAt' => optional($claim->created_at)->toIso8601String(),
                    'chore' => $claim->relationLoaded('chore')
                        ? [
                            'id' => $claim->chore->id,
                            'title' => $claim->chore->title,
                            'pointsValue' => $claim->chore->points_value,
                            'emoji' => $claim->chore->emoji,
                        ]
                        : null,
                    'user' => $claim->relationLoaded('user')
                        ? [
                            'id' => $claim->user->id,
                            'name' => $claim->user->name,
                        ]
                        : null,
                ])
                ->values(),
            'rewards' => Reward::query()
                ->latest()
                ->get()
                ->map(fn (Reward $reward) => [
                    'id' => $reward->id,
                    'name' => $reward->name,
                    'pointsCost' => $reward->points_cost,
                    'type' => $reward->type,
                    'durationMinutes' => $reward->duration_minutes,
                    'emoji' => $reward->emoji,
                    'portalOnly' => $reward->type === 'wifi' && filled(config('services.unifi.portal_ssid')),
                ])
                ->values(),
            'redemptions' => $redemptions->map(fn (RewardRedemption $redemption) => [
                'id' => $redemption->id,
                'status' => $redemption->status,
                'voucherCode' => $redemption->voucher_code,
                'redeemedAt' => optional($redemption->redeemed_at)->toIso8601String(),
                'user' => $redemption->relationLoaded('user')
                   ? [
                       'id' => $redemption->user->id,
                       'name' => $redemption->user->name,
                   ]
                   : null,
                'reward' => $redemption->reward
                    ? [
                        'id' => $redemption->reward->id,
                        'name' => $redemption->reward->name,
                        'durationMinutes' => $redemption->reward->duration_minutes,
                    ]
                    : null,
            ])->values(),
        ]);
    }

    /**
     * Get available chores for a teen (not claimed in current period).
     */
    private function getAvailableChores($chores, User $teen, ClaimService $claimService): array
    {
        $now = Carbon::now();

        return $chores->filter(function (Chore $chore) use ($teen, $claimService, $now) {
            if ($chore->recurrence_type === 'none') {
                return true;
            }

            $periodStart = $claimService->calculatePeriodStart($chore, $now);

            $existing = ChoreClaim::query()
                ->where('chore_id', $chore->id)
                ->where('user_id', $teen->id)
                ->whereDate('period_start', $periodStart->toDateString())
                ->first();

            return ! $existing;
        })->map(fn (Chore $chore) => [
            'id' => $chore->id,
            'title' => $chore->title,
            'description' => $chore->description,
            'pointsValue' => $chore->points_value,
            'category' => $chore->category,
            'emoji' => $chore->emoji,
            'recurrenceType' => $chore->recurrence_type,
        ])->values()->toArray();
    }
}
