<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property Chore $chore
 * @property User $user
 */
class ChoreClaim extends Model
{
    use HasFactory;

    protected $guarded = [];

    /** Deleted chores stay reachable so that claim history keeps its titles. */
    public function chore(): BelongsTo
    {
        return $this->belongsTo(Chore::class)->withTrashed();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
