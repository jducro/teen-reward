<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property Reward|null $reward
 * @property User|null $user
 * @property User|null $giver
 */
class RewardRedemption extends Model
{
    use HasFactory;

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

    /** The parent who gave the reward, or null when the teen redeemed it. */
    public function giver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'given_by');
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(UserDevice::class, 'user_device_id');
    }

    public function deviceAccessGrants(): HasMany
    {
        return $this->hasMany(DeviceAccessGrant::class);
    }
}
