<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $user_id
 * @property int|null $created_by
 * @property Carbon $starts_at
 * @property Carbon $ends_at
 * @property Carbon|null $cancelled_at
 * @property Carbon|null $wifi_revoke_attempted_at
 * @property string|null $wifi_revoke_status
 * @property string|null $wifi_revoke_error
 */
class TeenBan extends Model
{
    protected $fillable = ['user_id', 'created_by', 'starts_at', 'ends_at', 'cancelled_at', 'wifi_revoke_attempted_at', 'wifi_revoke_status', 'wifi_revoke_error'];

    protected function casts(): array
    {
        return ['starts_at' => 'datetime', 'ends_at' => 'datetime', 'cancelled_at' => 'datetime', 'wifi_revoke_attempted_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @return HasMany<TeenBanWifiRevocation, $this> */
    public function wifiRevocations(): HasMany
    {
        return $this->hasMany(TeenBanWifiRevocation::class);
    }

    public function isActive(): bool
    {
        return $this->cancelled_at === null && $this->starts_at->lte(now()) && $this->ends_at->gt(now());
    }
}
