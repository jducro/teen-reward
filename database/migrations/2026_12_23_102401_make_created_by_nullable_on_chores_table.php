<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('chores', function (Blueprint $table) {
            $table->dropForeign(['created_by']);
        });

        Schema::table('chores', function (Blueprint $table) {
            $table->foreignId('created_by')->nullable()->change();
            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     *
     * The column stays nullable: chores whose creator was deleted have no user to point back to.
     */
    public function down(): void
    {
        Schema::table('chores', function (Blueprint $table) {
            $table->dropForeign(['created_by']);
        });

        Schema::table('chores', function (Blueprint $table) {
            $table->foreign('created_by')->references('id')->on('users');
        });
    }
};
