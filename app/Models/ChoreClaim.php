<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property Chore $chore
 * @property User $user
 * @property string|null $rejection_reason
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

    /**
     * Requires the `chore` and `user` relations to be loaded.
     *
     * @return array<string, mixed>
     */
    public function toApiArray(): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status,
            'rejectionReason' => $this->rejection_reason,
            'createdAt' => $this->created_at?->toIso8601String(),
            'chore' => [
                'id' => $this->chore->id,
                'title' => $this->chore->title,
                'pointsValue' => $this->chore->points_value,
                'emoji' => $this->chore->emoji,
            ],
            'user' => [
                'id' => $this->user->id,
                'name' => $this->user->name,
            ],
        ];
    }
}
