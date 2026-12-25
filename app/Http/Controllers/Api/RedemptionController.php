<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\HistoryRequest;
use App\Models\RewardRedemption;
use Illuminate\Http\JsonResponse;

class RedemptionController extends Controller
{
    /**
     * Redemption history, newest first: every teen's for a parent, their own for a teen.
     */
    public function index(HistoryRequest $request): JsonResponse
    {
        $userId = $request->historyUserId();

        $redemptions = RewardRedemption::query()
            ->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->with(['reward', 'user', 'giver'])
            ->orderByDesc('id')
            ->cursorPaginate(HistoryRequest::PER_PAGE);

        return response()->json([
            'data' => $redemptions->getCollection()->map(fn (RewardRedemption $redemption): array => [
                'id' => $redemption->id,
                'status' => $redemption->status,
                'voucherCode' => $redemption->voucher_code,
                'redeemedAt' => $redemption->redeemed_at?->toIso8601String(),
                'user' => $redemption->user
                    ? ['id' => $redemption->user->id, 'name' => $redemption->user->name]
                    : null,
                'reward' => $redemption->reward
                    ? ['id' => $redemption->reward->id, 'name' => $redemption->reward->name]
                    : null,
                'givenBy' => $redemption->giver
                    ? ['id' => $redemption->giver->id, 'name' => $redemption->giver->name]
                    : null,
            ])->values(),
            'nextCursor' => $redemptions->nextCursor()?->encode(),
        ]);
    }
}
