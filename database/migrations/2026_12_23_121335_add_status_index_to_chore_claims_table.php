<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Pending claims are looked up on every app load.
     */
    public function up(): void
    {
        Schema::table('chore_claims', function (Blueprint $table) {
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::table('chore_claims', function (Blueprint $table) {
            $table->dropIndex(['status']);
        });
    }
};
