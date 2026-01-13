<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaskPermissionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_dosen_can_create_tasks()
    {
        $student = User::factory()->create(['role' => 'mahasiswa']);
        $dosen = User::factory()->create(['role' => 'dosen']);

        // student attempt
        $this->actingAs($student, 'sanctum');
        $resp = $this->postJson('/api/tasks', ['title' => 'S', 'description' => 'x']);
        $resp->assertStatus(403);

        // dosen attempt
        $this->actingAs($dosen, 'sanctum');
        $resp2 = $this->postJson('/api/tasks', ['title' => 'S', 'description' => 'x', 'recipient_id' => $student->id]);
        $resp2->assertStatus(201);
        $this->assertDatabaseHas('tasks', ['title' => 'S']);
    }
}