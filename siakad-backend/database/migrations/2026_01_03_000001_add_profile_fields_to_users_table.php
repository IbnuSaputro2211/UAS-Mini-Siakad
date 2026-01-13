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
        Schema::table('users', function (Blueprint $table) {
            $table->string('nim')->unique()->after('id');
            $table->string('role')->default('mahasiswa')->after('email');
            $table->string('kelas')->nullable()->after('role');
            $table->text('alamat')->nullable()->after('kelas');
            $table->string('foto_url')->nullable()->after('alamat');
            $table->boolean('must_change_password')->default(true)->after('password');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['nim', 'role', 'kelas', 'alamat', 'foto_url', 'must_change_password']);
        });
    }
};
