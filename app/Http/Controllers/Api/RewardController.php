<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\UniFiSyncLog;
use App\Models\User;
use App\Services\RewardLimitService;
use App\Services\UniFiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class RewardController extends Controller
{
    public function __construct(private UniFiService $unifiService, private RewardLimitService $rewardLimitService) {}

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        Reward::query()->create($this->validateReward($request));

        return response()->json([
            'message' => __('messages.reward.created'),
        ], 201);
    }

    public function update(Request $request, Reward $reward): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $reward->update($this->validateReward($request));

        return response()->json([
            'message' => __('messages.reward.updated'),
        ]);
    }

    public function destroy(Request $request, Reward $reward): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $reward->delete();

        return response()->json([
            'message' => __('messages.reward.deleted'),
        ]);
    }

    public function redeem(Reward $reward): JsonResponse
    {
        $user = auth()->user();

        abort_unless($user?->role === 'teen', 403);

        if ($reward->type === 'wifi' && config('services.unifi.portal_ssid')) {
            return response()->json([
                'message' => $user->isTemporarilyBanned()
                    ? $user->temporaryBanMessage()
                    : __('messages.reward.use_portal'),
            ], 422);
        }

        $redemption = DB::transaction(function () use ($user, $reward): RewardRedemption|string {
            $lockedUser = User::query()->lockForUpdate()->findOrFail($user->id);

            if ($lockedUser->isTemporarilyBanned()) {
                return $lockedUser->temporaryBanMessage();
            }

            if ($this->rewardLimitService->isReached($reward, $lockedUser)) {
                return $this->rewardLimitService->reachedMessage($reward);
            }

            if ($lockedUser->points_balance < $reward->points_cost) {
                return __('messages.reward.not_enough_points');
            }

            $lockedUser->decrement('points_balance', $reward->points_cost);

            return RewardRedemption::query()->create([
                'user_id' => $lockedUser->id,
                'reward_id' => $reward->id,
                'status' => $reward->type === 'wifi' ? 'pending' : RewardRedemption::AWAITING_DELIVERY,
                'points_spent' => $reward->points_cost,
                'redeemed_at' => now(),
                'unifi_sync_status' => $reward->type === 'wifi' ? 'pending' : null,
            ]);
        });

        if (is_string($redemption)) {
            return response()->json(['message' => $redemption], 422);
        }

        // Physical rewards don't need WiFi voucher generation
        if ($reward->type === 'physical') {
            return response()->json([
                'message' => __('messages.reward.redeemed', ['reward' => $reward->name]),
                'rewardCode' => 'PHYSICAL_'.$redemption->id,
            ], 201);
        }

        try {
            $voucher = $this->unifiService->generateVoucher(
                duration: $reward->duration_minutes,
                bandwidth: null,
                note: $user->name.' - '.$reward->name
            );
        } catch (\Throwable $exception) {
            return $this->handleVoucherFailure($redemption, $reward, $exception);
        }

        $redemption->update([
            'status' => 'fulfilled',
            'voucher_code' => $voucher['code'],
            'voucher_expires_at' => $voucher['expires_at'],
            'unifi_sync_status' => 'synced',
        ]);

        UniFiSyncLog::create([
            'redemption_id' => $redemption->id,
            'status' => 'success',
            'api_response' => ['code' => $voucher['code']],
        ]);

        return $this->voucherResponse($voucher['code'], $voucher['expires_at']);
    }

    /**
     * Parent-initiated redemption of a physical reward, paid with the teen's points: for a teen who cannot use the app.
     */
    public function redeemForTeen(Request $request, Reward $reward): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $validated = $request->validate([
            'teen_id' => ['required', 'integer', Rule::exists('users', 'id')->where('role', 'teen')],
        ]);

        if ($reward->type !== 'physical') {
            return response()->json(['message' => __('messages.reward.only_physical_for_teen')], 422);
        }

        $teen = DB::transaction(function () use ($validated, $reward): User|string {
            $lockedTeen = User::query()->lockForUpdate()->findOrFail($validated['teen_id']);

            if ($lockedTeen->isTemporarilyBanned()) {
                return $lockedTeen->temporaryBanMessage();
            }

            if ($this->rewardLimitService->isReached($reward, $lockedTeen)) {
                return $this->rewardLimitService->reachedMessage($reward);
            }

            if ($lockedTeen->points_balance < $reward->points_cost) {
                return __('messages.reward.teen_not_enough_points');
            }

            $lockedTeen->decrement('points_balance', $reward->points_cost);
            $lockedTeen->redemptions()->create([
                'reward_id' => $reward->id,
                'status' => 'fulfilled',
                'points_spent' => $reward->points_cost,
                'redeemed_at' => now(),
            ]);

            return $lockedTeen;
        });

        if (is_string($teen)) {
            return response()->json(['message' => $teen], 422);
        }

        return response()->json([
            'message' => __('messages.reward.redeemed_for_teen', ['reward' => $reward->name, 'teen' => $teen->name]),
        ], 201);
    }

    /**
     * Refund the teen when UniFi cannot issue a voucher. Local environments get a demo code instead.
     */
    private function handleVoucherFailure(RewardRedemption $redemption, Reward $reward, \Throwable $exception): JsonResponse
    {
        report($exception);

        UniFiSyncLog::create([
            'redemption_id' => $redemption->id,
            'status' => 'failure',
            'error_message' => $exception->getMessage(),
        ]);

        if (app()->isLocal()) {
            $voucherCode = 'DEMO-'.strtoupper(substr(md5($redemption->id.now()), 0, 8));
            $expiresAt = now()->addMinutes($reward->duration_minutes);

            $redemption->update([
                'status' => 'fulfilled',
                'voucher_code' => $voucherCode,
                'voucher_expires_at' => $expiresAt,
                'unifi_sync_status' => 'fallback',
            ]);

            return $this->voucherResponse($voucherCode, $expiresAt);
        }

        DB::transaction(function () use ($redemption, $reward): void {
            User::query()->whereKey($redemption->user_id)->increment('points_balance', $reward->points_cost);
            $redemption->update(['status' => 'failed', 'unifi_sync_status' => 'failed']);
        });

        return response()->json(['message' => __('messages.reward.voucher_failed')], 503);
    }

    private function voucherResponse(string $code, mixed $expiresAt): JsonResponse
    {
        return response()->json([
            'message' => __('messages.reward.redeemed_with_voucher', ['voucher' => $code]),
            'voucherCode' => $code,
            'voucherExpiresAt' => $expiresAt,
        ], 201);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateReward(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'type' => ['required', 'in:physical,wifi'],
            'points_cost' => ['required', 'integer', 'min:0'],
            'frequency' => ['sometimes', 'required', Rule::in(Reward::FREQUENCIES)],
            'duration_minutes' => ['required_if:type,wifi', 'nullable', 'integer', 'min:1'],
            'emoji' => ['nullable', 'string', 'max:255'],
        ]);

        $data['emoji'] = filled($data['emoji'] ?? null) ? $data['emoji'] : '🎁';

        // Wi-Fi rewards are already bounded by their duration.
        if ($data['type'] === 'wifi') {
            $data['frequency'] = 'none';
        }

        return $data;
    }
}
