<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('schedules', function (Blueprint $table) {
            $table->id();
            $table->string('kode_matkul')->nullable();
            $table->string('nama_matkul');
            $table->unsignedTinyInteger('day_of_week'); // 0 (Sunday) - 6 (Saturday)
            $table->time('start_time');
            $table->time('end_time');
            $table->string('ruang')->nullable();
            $table->string('dosen')->nullable();
            $table->string('semester')->nullable();
            $table->string('kelas')->nullable(); // e.g. "R" or "NR" or specific cohort
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('schedules');
    }
};
