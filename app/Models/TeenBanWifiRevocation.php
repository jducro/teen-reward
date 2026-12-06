<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TeenBanWifiRevocation extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return ['attempts' => 'integer'];
    }

    public function ban(): BelongsTo
    {
        return $this->belongsTo(TeenBan::class, 'teen_ban_id');
    }
}
