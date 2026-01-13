<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Be safe if the columns already exist (idempotent migration)
        if (!Schema::hasColumn('devices', 'token')) {
            Schema::table('devices', function (Blueprint $table) {
                // Add new columns (add unique index separately to avoid potential duplicate value errors)
                $table->string('token')->nullable()->after('fcm_token');
                $table->string('token_type')->default('expo')->after('token');
            });

            // Copy existing fcm_token values into token for rows where token is null
            DB::statement("UPDATE devices SET token = fcm_token WHERE token IS NULL AND fcm_token IS NOT NULL");

            // Try to add a unique index for token if possible (ignore failures)
            try {
                Schema::table('devices', function (Blueprint $table) {
                    $table->unique('token');
                });
            } catch (\Throwable $e) {
                // ignore index creation errors (e.g., duplicate values exist)
            }
        }
    }

    public function down(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            if (Schema::hasColumn('devices', 'token')) {
                $table->dropUnique(['token']);
                $table->dropColumn('token');
            }
            if (Schema::hasColumn('devices', 'token_type')) {
                $table->dropColumn('token_type');
            }
        });
    }
};