<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('teen_ban_wifi_revocations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('teen_ban_id')->constrained()->cascadeOnDelete();
            $table->string('mac_address');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->string('status')->default('pending');
            $table->string('error_message', 500)->nullable();
            $table->timestamps();
            $table->unique(['teen_ban_id', 'mac_address']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('teen_ban_wifi_revocations');
    }
};
