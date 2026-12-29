<?php

namespace App\Models;

use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Passkeys\Contracts\PasskeyUser;
use Laravel\Passkeys\PasskeyAuthenticatable;

/**
 * @property int $id
 * @property string $name
 * @property string|null $email
 * @property string|null $email_verified_at
 * @property string $role
 * @property int $points_balance
 * @property string|null $password
 * @property string|null $remember_token
 * @property-read Collection<int, TeenBan> $bans
 *
 * @method static \Illuminate\Database\Eloquent\Builder|User create(array $attributes = [])
 */
#[Fillable(['name', 'email', 'password', 'role', 'points_balance'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    use HasFactory, Notifiable, PasskeyAuthenticatable;

    protected $casts = [
        'email_verified_at' => 'datetime',
        'password' => 'hashed',
        'points_balance' => 'integer',
    ];

    public function chores(): HasMany
    {
        return $this->hasMany(Chore::class, 'assigned_to');
    }

    public function completions(): HasMany
    {
        return $this->hasMany(ChoreCompletion::class);
    }

    public function redemptions(): HasMany
    {
        return $this->hasMany(RewardRedemption::class);
    }

    /** @return HasMany<TeenBan, $this> */
    public function bans(): HasMany
    {
        return $this->hasMany(TeenBan::class);
    }

    public function isTemporarilyBanned(): bool
    {
        return $this->activeBan() !== null;
    }

    public function activeBan(): ?TeenBan
    {
        return $this->bans()
            ->whereNull('cancelled_at')
            ->where('starts_at', '<=', now())
            ->where('ends_at', '>', now())
            ->orderBy('ends_at')
            ->first();
    }

    /**
     * The next ban that has not started yet, if any.
     */
    public function nextBan(): ?TeenBan
    {
        return $this->bans()
            ->whereNull('cancelled_at')
            ->where('starts_at', '>', now())
            ->orderBy('starts_at')
            ->first();
    }

    public function temporaryBanEndLabel(?TeenBan $ban = null): ?string
    {
        $ban ??= $this->activeBan();

        if ($ban === null) {
            return null;
        }

        return $this->formatBanEnd($ban);
    }

    public function temporaryBanMessage(): string
    {
        $ban = $this->activeBan();

        return $ban === null
            ? __('messages.teen_ban.active')
            : __('messages.teen_ban.active_until', ['ends_at' => $this->formatBanEnd($ban)]);
    }

    private function formatBanEnd(TeenBan $ban): string
    {
        $format = app()->getLocale() === 'fr' ? 'd/m/Y à H:i T' : 'm/d/Y g:i A T';

        return $ban->ends_at->copy()->setTimezone(config('app.user_timezone', 'Europe/Paris'))->format($format);
    }
}
