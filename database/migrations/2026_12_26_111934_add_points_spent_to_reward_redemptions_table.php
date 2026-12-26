<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reward_redemptions', function (Blueprint $table): void {
            $table->unsignedInteger('points_spent')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('reward_redemptions', function (Blueprint $table): void {
            $table->dropColumn('points_spent');
        });
    }
};
