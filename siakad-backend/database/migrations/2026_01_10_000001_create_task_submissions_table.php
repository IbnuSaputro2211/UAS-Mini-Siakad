<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::create('task_submissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->string('file_path')->nullable();
            $table->string('file_url')->nullable();
            $table->boolean('is_late')->default(false);
            $table->timestamps();

            $table->unique(['task_id', 'user_id']); // one submission per user per task
        });
    }

    public function down()
    {
        Schema::dropIfExists('task_submissions');
    }
};