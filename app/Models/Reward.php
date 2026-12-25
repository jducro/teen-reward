<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Reward extends Model
{
    use HasFactory, SoftDeletes;

    public const FREQUENCIES = ['none', 'daily', 'twice_weekly', 'weekly', 'monthly'];

    protected $guarded = [];

    protected $attributes = ['frequency' => 'none'];

    /** How many times each teen can redeem the reward per period, or null without a limit. */
    public function redemptionsPerPeriod(): ?int
    {
        return match ($this->frequency) {
            'daily', 'weekly', 'monthly' => 1,
            'twice_weekly' => 2,
            default => null,
        };
    }

    public function redemptions()
    {
        return $this->hasMany(RewardRedemption::class);
    }
}
