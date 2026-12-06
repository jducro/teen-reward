<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TeenBan;
use App\Models\User;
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
        DB::transaction(function () use ($ban): void {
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

        return response()->json(['message' => __('messages.teen_ban.saved')]);
    }

    public function cancelBan(Request $request, User $teen, TeenBan $ban): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);
        abort_unless($teen->role === 'teen' && $ban->user_id === $teen->id, 404);
        abort_if($ban->cancelled_at !== null || $ban->ends_at->lte(now()), 422, __('messages.teen_ban.cannot_cancel'));

        $ban->update(['cancelled_at' => now()]);

        return response()->json(['message' => __('messages.teen_ban.cancelled')]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()?->role === 'parent', 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique(User::class, 'email')],
            'points_balance' => ['required', 'integer', 'min:0'],
            'password' => ['required', 'confirmed', Rules\Password::defaults()],
        ]);

        User::query()->create([
            'name' => $data['name'],
            'email' => $data['email'],
            'role' => 'teen',
            'points_balance' => $data['points_balance'],
            'password' => Hash::make($data['password']),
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
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique(User::class, 'email')->ignore($teen->id)],
            'points_balance' => ['required', 'integer', 'min:0'],
            'password' => ['nullable', 'confirmed', Rules\Password::defaults()],
        ]);

        $payload = [
            'name' => $data['name'],
            'email' => $data['email'],
            'points_balance' => $data['points_balance'],
        ];

        if (filled($data['password'] ?? null)) {
            $payload['password'] = Hash::make($data['password']);
        }

        $teen->update($payload);

        return response()->json([
            'message' => __('messages.teen.updated'),
        ]);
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
