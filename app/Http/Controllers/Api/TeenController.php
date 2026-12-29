<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TeenBan;
use App\Models\User;
use App\Services\TeenBanWifiOutcome;
use App\Services\TeenBanWifiService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules;
use Illuminate\Validation\ValidationException;

class TeenController extends Controller
{
    public function __construct(private readonly TeenBanWifiService $banWifiService) {}

    public function saveBan(Request $request, User $teen): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);
        abort_unless($teen->role === 'teen', 404);

        $data = $request->validate([
            'starts_at' => ['required', 'date_format:Y-m-d\\TH:i'],
            'ends_at' => ['required', 'date_format:Y-m-d\\TH:i'],
        ]);

        $userTimezone = (string) config('app.user_timezone', 'Europe/Paris');
        $startsAt = Carbon::parse($data['starts_at'], $userTimezone)->utc();
        $endsAt = Carbon::parse($data['ends_at'], $userTimezone)->utc();

        $ban = $teen->bans()
            ->whereNull('cancelled_at')
            ->where('starts_at', '<=', now())
            ->where('ends_at', '>', now())
            ->latest('starts_at')
            ->first();
        $ban ??= $teen->bans()->whereNull('cancelled_at')->where('starts_at', '>', now())->latest('starts_at')->first();
        if (($ban === null || ! $ban->isActive()) && $startsAt->lte(now())) {
            throw ValidationException::withMessages([
                'starts_at' => __('messages.teen_ban.start_in_future'),
            ]);
        }

        if ($endsAt->lte($startsAt)) {
            throw ValidationException::withMessages([
                'ends_at' => __('messages.teen_ban.end_after_start'),
            ]);
        }

        $ban ??= new TeenBan(['user_id' => $teen->id, 'created_by' => $request->user()->id]);
        $ban->fill(['starts_at' => $startsAt, 'ends_at' => $endsAt]);
        DB::transaction(function () use ($ban, $teen): void {
            $this->lockTeen($teen);
            if ($ban->exists && $ban->isDirty(['starts_at', 'ends_at'])) {
                $ban->wifiRevocations()->delete();
                $ban->fill([
                    'wifi_revoke_attempted_at' => null,
                    'wifi_revoke_status' => null,
                    'wifi_revoke_error' => null,
                ]);
            }
            $ban->save();
        });

        $outcome = $this->banWifiService->syncAccess($ban);

        return $this->banWifiResponse($outcome, match ($outcome) {
            TeenBanWifiOutcome::UpToDate => 'saved',
            TeenBanWifiOutcome::ShorteningFailed => 'saved_wifi_failed',
            TeenBanWifiOutcome::ExtensionFailed => 'saved_wifi_not_extended',
        });
    }

    public function cancelBan(Request $request, User $teen, TeenBan $ban): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);
        abort_unless($teen->role === 'teen' && $ban->user_id === $teen->id, 404);
        abort_if($ban->cancelled_at !== null || $ban->ends_at->lte(now()), 422, __('messages.teen_ban.cannot_cancel'));

        DB::transaction(function () use ($ban, $teen): void {
            $this->lockTeen($teen);
            $ban->update(['cancelled_at' => now()]);
        });
        $outcome = $this->banWifiService->syncAccess($ban);

        return $this->banWifiResponse($outcome, match ($outcome) {
            TeenBanWifiOutcome::UpToDate => 'cancelled',
            TeenBanWifiOutcome::ShorteningFailed => 'cancelled_wifi_failed',
            TeenBanWifiOutcome::ExtensionFailed => 'cancelled_wifi_not_extended',
        });
    }

    public function retryBanWifi(Request $request, User $teen, TeenBan $ban): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);
        abort_unless($teen->role === 'teen' && $ban->user_id === $teen->id, 404);
        abort_if($ban->cancelled_at !== null || $ban->ends_at->lte(now()), 422, __('messages.teen_ban.cannot_cancel'));

        $outcome = $this->banWifiService->retry($ban);

        return $this->banWifiResponse($outcome, match ($outcome) {
            TeenBanWifiOutcome::UpToDate => 'wifi_synced',
            TeenBanWifiOutcome::ShorteningFailed => 'wifi_failed',
            TeenBanWifiOutcome::ExtensionFailed => 'wifi_not_extended',
        });
    }

    private function banWifiResponse(TeenBanWifiOutcome $outcome, string $messageKey): JsonResponse
    {
        return response()->json([
            'message' => __('messages.teen_ban.'.$messageKey),
            'wifiFailed' => $outcome !== TeenBanWifiOutcome::UpToDate,
        ]);
    }

    /**
     * Wait for a Wi-Fi authorization in progress, so that it is either already recorded or sees the ban.
     */
    private function lockTeen(User $teen): void
    {
        User::query()->lockForUpdate()->findOrFail($teen->id);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'required_with:password', 'string', 'email', 'max:255', Rule::unique(User::class, 'email')],
            'points_balance' => ['required', 'integer', 'min:0'],
            'password' => ['nullable', 'required_with:email', 'confirmed', Rules\Password::defaults()],
        ]);

        User::query()->create([
            'name' => $data['name'],
            'email' => $data['email'] ?? null,
            'role' => 'teen',
            'points_balance' => $data['points_balance'],
            'password' => filled($data['password'] ?? null) ? Hash::make($data['password']) : null,
        ]);

        return response()->json([
            'message' => __('messages.teen.created'),
        ], 201);
    }

    public function update(Request $request, User $teen): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);
        abort_unless($teen->role === 'teen', 404);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['present', 'nullable', 'required_with:password', 'string', 'email', 'max:255', Rule::unique(User::class, 'email')->ignore($teen->id)],
            'points_balance' => ['required', 'integer', 'min:0'],
            'password' => ['nullable', Rule::requiredIf($teen->password === null && $request->filled('email')), 'confirmed', Rules\Password::defaults()],
        ]);

        $payload = [
            'name' => $data['name'],
            'email' => $data['email'],
            'points_balance' => $data['points_balance'],
        ];

        if (filled($data['password'] ?? null)) {
            $payload['password'] = Hash::make($data['password']);
        }

        DB::transaction(function () use ($teen, $payload): void {
            $teen->fill($payload);

            if ($teen->email === null) {
                $this->removeSignInMethods($teen);
            }

            $teen->save();
        });

        return response()->json([
            'message' => __('messages.teen.updated'),
        ]);
    }

    /**
     * Without an email the account is managed by a parent, so nothing may still sign in to it.
     */
    private function removeSignInMethods(User $teen): void
    {
        $teen->forceFill(['password' => null, 'remember_token' => null, 'email_verified_at' => null]);
        $teen->passkeys()->delete();
    }

    public function updatePoints(Request $request, User $teen): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);
        abort_unless($teen->role === 'teen', 404);

        $data = $request->validate([
            'points_balance' => ['required', 'integer', 'min:0'],
        ]);

        $teen->update([
            'points_balance' => $data['points_balance'],
        ]);

        return response()->json([
            'message' => __('messages.teen.points_updated'),
        ]);
    }

    public function destroy(Request $request, User $teen): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);
        abort_unless($teen->role === 'teen', 404);

        $teen->delete();

        return response()->json([
            'message' => __('messages.teen.deleted'),
        ]);
    }
}
