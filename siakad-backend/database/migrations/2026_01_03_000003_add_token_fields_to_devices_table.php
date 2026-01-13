<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            $table->string('token')->nullable()->after('fcm_token');
            $table->string('token_type')->default('fcm')->after('token');
        });

        // Migrate existing fcm_token to token
        DB::statement("UPDATE devices SET token = fcm_token WHERE token IS NULL");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            $table->dropColumn(['token', 'token_type']);
        });
    }
};
