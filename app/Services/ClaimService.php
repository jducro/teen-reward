<?php

namespace App\Services;

use App\Models\Chore;
use App\Models\ChoreClaim;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class ClaimService
{
    /**
     * Calculate the period start date for a chore based on its recurrence rules.
     *
     * Periods follow the calendar of the family's time zone. Only the date of the result is meaningful.
     */
    public function calculatePeriodStart(Chore $chore, Carbon $now): Carbon
    {
        $today = $this->familyDate($now);

        return match ($chore->recurrence_type) {
            'weekly' => $today->startOfWeek(),
            'monthly' => $today->startOfMonth(),
            'custom' => $this->calculateCustomPeriodStart($chore, $today),
            default => $today,
        };
    }

    /**
     * The family's calendar date at the given moment, as midnight UTC so that clock changes cannot skew date arithmetic.
     */
    private function familyDate(Carbon $moment): Carbon
    {
        return Carbon::parse($moment->copy()->setTimezone((string) config('app.user_timezone', 'Europe/Paris'))->toDateString(), 'UTC');
    }

    /**
     * Calculate custom period start based on chore creation date and interval.
     *
     * Weeks are counted from the Monday of the creation week and months from the first day of
     * the creation month, so periods match the calendar and short months are never skipped.
     */
    private function calculateCustomPeriodStart(Chore $chore, Carbon $today): Carbon
    {
        $interval = (int) ($chore->recurrence_interval ?? 1);
        $unit = $chore->recurrence_unit ?: 'days';
        $createdOn = $this->familyDate(Carbon::parse($chore->created_at));
        $anchor = match ($unit) {
            'weeks' => $createdOn->startOfWeek(),
            'months' => $createdOn->startOfMonth(),
            default => $createdOn,
        };
        $diff = (int) match ($unit) {
            'days' => $anchor->diffInDays($today),
            'weeks' => $anchor->diffInWeeks($today),
            'months' => $anchor->diffInMonths($today),
            default => $anchor->diffInDays($today),
        };
        $periodCount = intdiv($diff, max($interval, 1));

        return match ($unit) {
            'days' => $anchor->copy()->addDays($periodCount * $interval),
            'weeks' => $anchor->copy()->addWeeks($periodCount * $interval),
            'months' => $anchor->copy()->addMonths($periodCount * $interval),
            default => $anchor->copy()->addDays($periodCount * $interval),
        };
    }

    /**
     * The teen's latest claim for the chore's current period, or null without one. Only a rejected claim can be made again.
     *
     * @param  Collection<int, ChoreClaim>  $claims  Claims of a single teen, newest first
     */
    public function currentClaim(Chore $chore, Collection $claims, Carbon $now): ?ChoreClaim
    {
        if (! $chore->isRecurring()) {
            return null;
        }

        $periodStart = $this->calculatePeriodStart($chore, $now)->toDateString();

        return $claims->first(
            fn (ChoreClaim $claim): bool => $claim->chore_id === $chore->id
                && $claim->period_start !== null
                && Carbon::parse($claim->period_start)->toDateString() === $periodStart
        );
    }

    /**
     * @param  Collection<int, ChoreClaim>  $claims  Claims of a single teen, newest first
     */
    public function canBeClaimed(Chore $chore, Collection $claims, Carbon $now): bool
    {
        $claim = $this->currentClaim($chore, $claims, $now);

        return $claim === null || $claim->status === 'rejected';
    }

    /**
     * Claims that may belong to the current period of the given recurring chores, in a single query.
     *
     * @param  Collection<int, Chore>  $chores
     * @param  array<int, int>  $teenIds
     * @return Collection<int, ChoreClaim>
     */
    public function recentClaims(Collection $chores, array $teenIds, Carbon $now): Collection
    {
        $recurringChores = $chores->filter(fn (Chore $chore): bool => $chore->isRecurring());
        $oldestPeriodStart = $recurringChores
            ->map(fn (Chore $chore): string => $this->calculatePeriodStart($chore, $now)->toDateString())
            ->min();

        return ChoreClaim::query()
            ->whereIn('user_id', $teenIds)
            ->whereIn('chore_id', $recurringChores->modelKeys())
            ->where('period_start', '>=', $oldestPeriodStart ?? $now->toDateString())
            ->orderByDesc('id')
            ->get();
    }

    /**
     * Create a new chore claim for a user (teen-initiated).
     *
     * @return array{success: bool, message: string, status_code: int, claim?: ChoreClaim}
     */
    public function createClaimForTeen(Chore $chore, User $teen): array
    {
        return $this->createClaim($chore, $teen, approved: false);
    }

    /**
     * Create and immediately approve a chore claim on behalf of a teen, awarding its points.
     *
     * @return array{success: bool, message: string, status_code: int, claim?: ChoreClaim}
     */
    public function createAndApproveClaim(Chore $chore, User $teen): array
    {
        return $this->createClaim($chore, $teen, approved: true);
    }

    /**
     * Approve a pending claim and award its points exactly once.
     *
     * @return array{success: bool, message: string, status_code: int, claim?: ChoreClaim}
     */
    public function approveClaim(ChoreClaim $claim): array
    {
        return DB::transaction(function () use ($claim): array {
            $teen = User::query()->lockForUpdate()->findOrFail($claim->user_id);
            $lockedClaim = ChoreClaim::query()->with('chore')->lockForUpdate()->findOrFail($claim->id);

            if ($lockedClaim->status !== 'pending') {
                return $this->failure(__('messages.claim.only_pending_can_be_approved'));
            }

            if ($teen->isTemporarilyBanned()) {
                return $this->failure($teen->temporaryBanMessage());
            }

            $points = $lockedClaim->chore->points_value;
            $teen->increment('points_balance', $points);
            $lockedClaim->update([
                'status' => 'approved',
                'points_awarded' => $points,
            ]);

            return [
                'success' => true,
                'message' => __('messages.claim.approved'),
                'claim' => $lockedClaim,
                'status_code' => 200,
            ];
        });
    }

    /**
     * Reject a pending claim, which the teen can then make again.
     *
     * @return array{success: bool, message: string, status_code: int, claim?: ChoreClaim}
     */
    public function rejectClaim(ChoreClaim $claim, ?string $reason = null): array
    {
        return DB::transaction(function () use ($claim, $reason): array {
            $lockedClaim = ChoreClaim::query()->lockForUpdate()->findOrFail($claim->id);

            if ($lockedClaim->status !== 'pending') {
                return $this->failure(__('messages.claim.only_pending_can_be_rejected'));
            }

            $lockedClaim->update(['status' => 'rejected', 'rejection_reason' => $reason]);

            return [
                'success' => true,
                'message' => __('messages.claim.rejected'),
                'claim' => $lockedClaim,
                'status_code' => 200,
            ];
        });
    }

    /**
     * Locking the teen serializes concurrent requests, so a period cannot be claimed twice.
     *
     * @return array{success: bool, message: string, status_code: int, claim?: ChoreClaim}
     */
    private function createClaim(Chore $chore, User $teen, bool $approved): array
    {
        return DB::transaction(function () use ($chore, $teen, $approved): array {
            $lockedTeen = User::query()->lockForUpdate()->findOrFail($teen->id);

            if ($lockedTeen->isTemporarilyBanned()) {
                return $this->failure($lockedTeen->temporaryBanMessage());
            }

            $periodStart = $this->calculatePeriodStart($chore, Carbon::now())->toDateString();

            $alreadyClaimed = $chore->isRecurring() && ChoreClaim::query()
                ->where('chore_id', $chore->id)
                ->where('user_id', $lockedTeen->id)
                ->whereDate('period_start', $periodStart)
                ->where('status', '!=', 'rejected')
                ->exists();

            if ($alreadyClaimed) {
                return $this->failure(__('messages.claim.already_claimed_current_period'));
            }

            if ($approved) {
                $lockedTeen->increment('points_balance', $chore->points_value);
            }

            $claim = ChoreClaim::query()->create([
                'chore_id' => $chore->id,
                'user_id' => $lockedTeen->id,
                'period_start' => $periodStart,
                'status' => $approved ? 'approved' : 'pending',
                'points_awarded' => $approved ? $chore->points_value : null,
            ]);

            return [
                'success' => true,
                'message' => $approved
                    ? trans_choice('messages.claim.points_given', $chore->points_value, ['teen' => $lockedTeen->name])
                    : __('messages.claim.submitted_for_approval'),
                'claim' => $claim,
                'status_code' => 201,
            ];
        });
    }

    /**
     * @return array{success: bool, message: string, status_code: int}
     */
    private function failure(string $message): array
    {
        return ['success' => false, 'message' => $message, 'status_code' => 422];
    }
}
