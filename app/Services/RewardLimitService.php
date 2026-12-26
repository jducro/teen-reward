<?php

namespace App\Services;

use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;

/**
 * Limits how often each teen can redeem a reward. Periods follow the calendar of the family's time zone.
 */
class RewardLimitService
{
    /**
     * Call it while the teen's row is locked, so that two requests cannot both take the last redemption.
     */
    public function isReached(Reward $reward, User $teen): bool
    {
        return $this->teensAtLimit($reward, $this->recentRedemptions(new Collection([$reward]), [$teen->id])) !== [];
    }

    /**
     * Redemptions that may count towards the current period of the given rewards, in a single query.
     *
     * @param  Collection<int, Reward>  $rewards
     * @param  array<int, int>  $teenIds
     * @return Collection<int, RewardRedemption>
     */
    public function recentRedemptions(Collection $rewards, array $teenIds): Collection
    {
        $limitedRewards = $rewards->filter(fn (Reward $reward): bool => $reward->redemptionsPerPeriod() !== null);

        if ($limitedRewards->isEmpty() || $teenIds === []) {
            return new Collection;
        }

        return RewardRedemption::query()
            ->whereIn('user_id', $teenIds)
            ->whereIn('reward_id', $limitedRewards->modelKeys())
            ->whereNotIn('status', ['failed', 'cancelled'])
            ->where('redeemed_at', '>=', $limitedRewards->map(fn (Reward $reward): CarbonImmutable => $this->periodStart($reward)->utc())->min())
            ->get(['id', 'user_id', 'reward_id', 'redeemed_at']);
    }

    /**
     * @param  Collection<int, RewardRedemption>  $redemptions
     * @return array<int, int> Ids of the teens who must wait for the next period
     */
    public function teensAtLimit(Reward $reward, Collection $redemptions): array
    {
        $limit = $reward->redemptionsPerPeriod();

        if ($limit === null) {
            return [];
        }

        $periodStart = $this->periodStart($reward);

        return $redemptions
            ->filter(fn (RewardRedemption $redemption): bool => $redemption->reward_id === $reward->id && $redemption->redeemed_at->gte($periodStart))
            ->countBy('user_id')
            ->filter(fn (int $count): bool => $count >= $limit)
            ->keys()
            ->all();
    }

    public function nextPeriodStart(Reward $reward): ?CarbonImmutable
    {
        return match ($reward->frequency) {
            'daily' => $this->periodStart($reward)->addDay(),
            'twice_weekly', 'weekly' => $this->periodStart($reward)->addWeek(),
            'monthly' => $this->periodStart($reward)->addMonth(),
            default => null,
        };
    }

    public function reachedMessage(Reward $reward): string
    {
        return __('messages.reward.limit_reached', [
            'date' => $this->nextPeriodStart($reward)?->format(app()->getLocale() === 'fr' ? 'd/m/Y' : 'm/d/Y'),
        ]);
    }

    private function periodStart(Reward $reward): CarbonImmutable
    {
        $now = CarbonImmutable::now((string) config('app.user_timezone', 'Europe/Paris'));

        return match ($reward->frequency) {
            'twice_weekly', 'weekly' => $now->startOfWeek(CarbonInterface::MONDAY),
            'monthly' => $now->startOfMonth(),
            default => $now->startOfDay(),
        };
    }
}
