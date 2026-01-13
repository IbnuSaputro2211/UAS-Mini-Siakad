<?php

namespace Tests\Feature;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use App\Models\Task;
use App\Models\User;

class ConsolidateGroupTasksTest extends TestCase
{
    use RefreshDatabase;

    public function test_consolidate_duplicates_command_collapses_similar_tasks()
    {
        $dosen = User::factory()->create(['role' => 'dosen']);

        // create 3 tasks with same title within short time window
        $s1 = User::factory()->create(['role' => 'mahasiswa']);
        $s2 = User::factory()->create(['role' => 'mahasiswa']);
        $s3 = User::factory()->create(['role' => 'mahasiswa']);

        $t1 = Task::create(['title' => 'Pemrograman Java', 'description' => 'Kerjakan Halaman 10', 'user_id' => $s1->id, 'created_at' => now()->subMinutes(1)]);
        $t2 = Task::create(['title' => 'Pemrograman Java', 'description' => 'Kerjakan Halaman 10', 'user_id' => $s2->id, 'created_at' => now()]);
        $t3 = Task::create(['title' => 'Pemrograman Java', 'description' => 'Kerjakan Halaman 10', 'user_id' => $s3->id, 'created_at' => now()->addMinute()]);

        $this->artisan('tasks:consolidate-duplicates --minutes=5')->assertExitCode(0);

        // Only one task with that title should remain and it should be a group task
        $this->assertEquals(1, Task::where('title', 'Pemrograman Java')->count());
        $this->assertDatabaseHas('tasks', ['title' => 'Pemrograman Java', 'is_group' => 1]);
    }
}
