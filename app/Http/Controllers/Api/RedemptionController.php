<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\HistoryRequest;
use App\Models\RewardRedemption;
use App\Services\RedemptionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RedemptionController extends Controller
{
    public function __construct(private RedemptionService $redemptionService) {}

    /**
     * Redemption history, newest first: every teen's for a parent, their own for a teen.
     */
    public function index(HistoryRequest $request): JsonResponse
    {
        $userId = $request->historyUserId();

        $redemptions = RewardRedemption::query()
            ->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->with(['reward', 'user'])
            ->orderByDesc('id')
            ->cursorPaginate(HistoryRequest::PER_PAGE);

        return response()->json([
            'data' => $redemptions->getCollection()->map(fn (RewardRedemption $redemption): array => $redemption->toApiArray())->values(),
            'nextCursor' => $redemptions->nextCursor()?->encode(),
        ]);
    }

    public function deliver(Request $request, RewardRedemption $redemption): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $result = $this->redemptionService->deliver($redemption);

        return response()->json(['message' => $result['message']], $result['status_code']);
    }

    public function cancel(Request $request, RewardRedemption $redemption): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $result = $this->redemptionService->cancel($redemption);

        return response()->json(['message' => $result['message']], $result['status_code']);
    }
}
