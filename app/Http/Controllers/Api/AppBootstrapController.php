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
use App\Services\RewardLimitService;
use App\Services\WifiAccessService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AppBootstrapController extends Controller
{
    public function __invoke(Request $request, ClaimService $claimService, RewardLimitService $rewardLimitService, WifiAccessService $wifiAccessService): JsonResponse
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

        $pendingClaims = ChoreClaim::query()
            ->where('status', 'pending')
            ->when($user->role !== 'parent', fn ($query) => $query->where('user_id', $user->id))
            ->with(['chore', 'user'])
            ->orderByDesc('id')
            ->get();

        $rewardsRedeemed = RewardRedemption::query()
            ->whereIn('status', ['fulfilled', RewardRedemption::AWAITING_DELIVERY])
            ->when($user->role !== 'parent', fn ($query) => $query->where('user_id', $user->id))
            ->count();

        $redemptionsToDeliver = $user->role === 'parent'
            ? RewardRedemption::query()
                ->where('status', RewardRedemption::AWAITING_DELIVERY)
                ->with(['reward', 'user'])
                ->orderBy('id')
                ->get()
            : new Collection;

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
            ->when($user->role === 'parent', fn ($query) => $query->with('user'))
            ->when($user->role === 'teen', fn ($query) => $query->where('user_id', $user->id))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        $teenIds = $user->role === 'parent' ? $teens->modelKeys() : [$user->id];
        $rewards = Reward::query()->orderBy('points_cost')->orderBy('name')->get();
        $recentRedemptions = $rewardLimitService->recentRedemptions($rewards, $teenIds);

        $now = Carbon::now();
        $recentClaims = $claimService->recentClaims(
            $chores,
            $teenIds,
            $now,
        );

        $availableChoresByTeen = [];
        foreach ($teens as $teen) {
            $availableChoresByTeen[$teen->id] = $this->getAvailableChores(
                $chores,
                $recentClaims->where('user_id', $teen->id),
                $claimService,
                $now,
            );
        }

        $currentClaims = $user->role === 'teen'
            ? $chores->mapWithKeys(fn (Chore $chore): array => [$chore->id => $claimService->currentClaim($chore, $recentClaims, $now)])
            : collect();

        $userTimezone = (string) config('app.user_timezone', 'Europe/Paris');

        return response()->json([
            'csrfToken' => csrf_token(),
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'pointsBalance' => $user->points_balance,
                'ban' => $user->role === 'teen' ? $this->formatBan($user->activeBan(), $userTimezone) : null,
            ],
            'passkeys' => $user->passkeys()->orderBy('id')->get(['id', 'name', 'last_used_at'])->map(fn ($passkey) => [
                'id' => $passkey->id,
                'name' => $passkey->name,
                'lastUsedAt' => optional($passkey->last_used_at)->toIso8601String(),
            ])->values(),
            'stats' => [
                'availableChores' => $user->role === 'teen'
                    ? count($this->getAvailableChores($chores, $recentClaims, $claimService, $now))
                    : $chores->count(),
                'pendingClaims' => $pendingClaims->count(),
                'rewardsRedeemed' => $rewardsRedeemed,
            ],
            'teens' => $teens->map(fn (User $teen) => [
                'id' => $teen->id,
                'name' => $teen->name,
                'email' => $teen->email,
                'pointsBalance' => $teen->points_balance,
                'ban' => $this->formatBan($teen->bans->first(), $userTimezone),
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
                'currentClaimStatus' => $currentClaims->get($chore->id)?->status,
                'rejectionReason' => $currentClaims->get($chore->id)?->rejection_reason,
                'createdAt' => optional($chore->created_at)->toIso8601String(),
            ])->values(),
            'claims' => $pendingClaims->map(fn (ChoreClaim $claim): array => $claim->toApiArray())->values(),
            'redemptionsToDeliver' => $redemptionsToDeliver->map(fn (RewardRedemption $redemption): array => $redemption->toApiArray())->values(),
            'wifiSessions' => array_map(fn (array $session): array => [
                'teen' => ['id' => $session['teen']->id, 'name' => $session['teen']->name],
                'startedAt' => $session['startedAt']->toIso8601String(),
                'endsAt' => $session['endsAt']->toIso8601String(),
            ], $wifiAccessService->sessionsInProgress($teens)),
            'rewards' => $rewards
                ->map(fn (Reward $reward) => [
                    'id' => $reward->id,
                    'name' => $reward->name,
                    'pointsCost' => $reward->points_cost,
                    'type' => $reward->type,
                    'frequency' => $reward->frequency,
                    'nextPeriodOn' => $rewardLimitService->nextPeriodStart($reward)?->toDateString(),
                    'limitReachedBy' => $rewardLimitService->teensAtLimit($reward, $recentRedemptions),
                    'durationMinutes' => $reward->duration_minutes,
                    'emoji' => $reward->emoji,
                    'portalOnly' => $reward->type === 'wifi' && filled(config('services.unifi.portal_ssid')),
                ])
                ->values(),
        ]);
    }

    /**
     * @return array<string, mixed>|null
     */
    private function formatBan(?TeenBan $ban, string $userTimezone): ?array
    {
        if ($ban === null) {
            return null;
        }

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
    }

    /**
     * Get available chores for a teen (not claimed in the current period, or rejected).
     *
     * @param  Collection<int, Chore>  $chores
     * @param  Collection<int, ChoreClaim>  $claims  Recent claims of that teen
     * @return array<int, array<string, mixed>>
     */
    private function getAvailableChores(Collection $chores, Collection $claims, ClaimService $claimService, Carbon $now): array
    {
        return $chores->filter(
            fn (Chore $chore): bool => $claimService->canBeClaimed($chore, $claims, $now)
        )->map(fn (Chore $chore) => [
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
