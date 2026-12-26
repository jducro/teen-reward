<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\HistoryRequest;
use App\Http\Requests\RejectClaimRequest;
use App\Models\Chore;
use App\Models\ChoreClaim;
use App\Models\User;
use App\Services\ClaimService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ClaimController extends Controller
{
    public function __construct(private ClaimService $claimService) {}

    /**
     * Claim history, newest first: every teen's for a parent, their own for a teen.
     */
    public function index(HistoryRequest $request): JsonResponse
    {
        $userId = $request->historyUserId();

        $claims = ChoreClaim::query()
            ->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->with(['chore', 'user'])
            ->orderByDesc('id')
            ->cursorPaginate(HistoryRequest::PER_PAGE);

        return response()->json([
            'data' => $claims->getCollection()->map(fn (ChoreClaim $claim): array => $claim->toApiArray())->values(),
            'nextCursor' => $claims->nextCursor()?->encode(),
        ]);
    }

    /**
     * Teen-initiated claim (requires approval).
     */
    public function store(Request $request, Chore $chore): JsonResponse
    {
        abort_unless($request->user()?->role === 'teen', 403);

        $result = $this->claimService->createClaimForTeen($chore, $request->user());

        return response()->json([
            'message' => $result['message'],
        ], $result['status_code']);
    }

    /**
     * Parent-initiated claim (auto-approved with points awarded).
     */
    public function storeForTeen(Request $request, Chore $chore): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $validated = $request->validate([
            'teen_id' => 'required|exists:users,id',
        ]);

        $teen = User::findOrFail($validated['teen_id']);
        abort_unless($teen->role === 'teen', 422);

        $result = $this->claimService->createAndApproveClaim($chore, $teen);

        return response()->json([
            'message' => $result['message'],
        ], $result['status_code']);
    }

    public function approve(Request $request, ChoreClaim $claim): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $result = $this->claimService->approveClaim($claim);

        return response()->json([
            'message' => $result['message'],
        ], $result['status_code']);
    }

    public function reject(RejectClaimRequest $request, ChoreClaim $claim): JsonResponse
    {
        $result = $this->claimService->rejectClaim($claim, $request->validated('reason'));

        return response()->json([
            'message' => $result['message'],
        ], $result['status_code']);
    }
}
