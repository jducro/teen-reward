<?php

namespace App\Services;

use App\Models\RewardRedemption;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Follows physical rewards redeemed by a teen until a parent hands them over or cancels them.
 */
class RedemptionService
{
    /**
     * @return array{success: bool, message: string, status_code: int}
     */
    public function deliver(RewardRedemption $redemption): array
    {
        return DB::transaction(function () use ($redemption): array {
            $lockedRedemption = RewardRedemption::query()->lockForUpdate()->findOrFail($redemption->id);

            if ($lockedRedemption->status !== RewardRedemption::AWAITING_DELIVERY) {
                return $this->alreadyHandled();
            }

            $lockedRedemption->update(['status' => 'fulfilled']);

            return ['success' => true, 'message' => __('messages.redemption.delivered'), 'status_code' => 200];
        });
    }

    /**
     * Cancel a redemption and give back the points it cost, exactly once.
     *
     * @return array{success: bool, message: string, status_code: int}
     */
    public function cancel(RewardRedemption $redemption): array
    {
        return DB::transaction(function () use ($redemption): array {
            $teen = User::query()->lockForUpdate()->findOrFail($redemption->user_id);
            $lockedRedemption = RewardRedemption::query()->lockForUpdate()->findOrFail($redemption->id);

            if ($lockedRedemption->status !== RewardRedemption::AWAITING_DELIVERY) {
                return $this->alreadyHandled();
            }

            $teen->increment('points_balance', $lockedRedemption->points_spent);
            $lockedRedemption->update(['status' => 'cancelled']);

            return [
                'success' => true,
                'message' => __('messages.redemption.cancelled', ['points' => $lockedRedemption->points_spent, 'teen' => $teen->name]),
                'status_code' => 200,
            ];
        });
    }

    /**
     * @return array{success: bool, message: string, status_code: int}
     */
    private function alreadyHandled(): array
    {
        return ['success' => false, 'message' => __('messages.redemption.already_handled'), 'status_code' => 422];
    }
}
