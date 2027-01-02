<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property Reward|null $reward
 * @property User|null $user
 * @property Carbon|null $redeemed_at
 * @property Carbon $access_expires_at
 */
class RewardRedemption extends Model
{
    use HasFactory;

    /** Paid by a teen, and still to be handed over by a parent. */
    public const AWAITING_DELIVERY = 'awaiting_delivery';

    protected $guarded = [];

    protected $casts = [
        'redeemed_at' => 'datetime',
        'voucher_expires_at' => 'datetime',
        'access_expires_at' => 'datetime',
    ];

    /** Deleted rewards stay reachable so that history and active Wi-Fi access keep working. */
    public function reward(): BelongsTo
    {
        return $this->belongsTo(Reward::class)->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(UserDevice::class, 'user_device_id');
    }

    /** @return HasMany<DeviceAccessGrant, $this> */
    public function deviceAccessGrants(): HasMany
    {
        return $this->hasMany(DeviceAccessGrant::class);
    }

    /**
     * Load `reward` and `user` first when formatting a list.
     *
     * @return array<string, mixed>
     */
    public function toApiArray(): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status,
            'pointsSpent' => $this->points_spent,
            'voucherCode' => $this->voucher_code,
            'redeemedAt' => $this->redeemed_at?->toIso8601String(),
            'user' => $this->user ? ['id' => $this->user->id, 'name' => $this->user->name] : null,
            'reward' => $this->reward ? ['id' => $this->reward->id, 'name' => $this->reward->name] : null,
        ];
    }
}
