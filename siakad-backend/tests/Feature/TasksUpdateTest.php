<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TasksUpdateTest extends TestCase
{
    use RefreshDatabase;

    public function test_non_owner_can_toggle_is_done()
    {
        $owner = User::factory()->create(['nim' => '20260110']);
        $other = User::factory()->create(['nim' => '20260111']);

        $task = Task::create(['user_id' => $owner->id, 'title' => 'Owner Task', 'is_done' => false]);

        $response = $this->actingAs($other, 'sanctum')->putJson("/api/tasks/{$task->id}", [
            'is_done' => true,
        ]);

        $response->assertStatus(200)->assertJsonFragment(['is_done' => true]);

        $this->assertDatabaseHas('tasks', ['id' => $task->id, 'is_done' => true]);
    }

    public function test_non_owner_cannot_update_other_fields()
    {
        $owner = User::factory()->create(['nim' => '20260112']);
        $other = User::factory()->create(['nim' => '20260113']);

        $task = Task::create(['user_id' => $owner->id, 'title' => 'Do not change', 'is_done' => false]);

        $response = $this->actingAs($other, 'sanctum')->putJson("/api/tasks/{$task->id}", [
            'title' => 'Hacked Title',
        ]);

        $response->assertStatus(403);

        $this->assertDatabaseHas('tasks', ['id' => $task->id, 'title' => 'Do not change']);
    }

    public function test_any_user_can_view_task()
    {
        $owner = User::factory()->create(['nim' => '20260114']);
        $other = User::factory()->create(['nim' => '20260115']);

        $task = Task::create(['user_id' => $owner->id, 'title' => 'Visible Task', 'is_done' => false]);

        $response = $this->actingAs($other, 'sanctum')->getJson("/api/tasks/{$task->id}");

        $response->assertStatus(200)->assertJsonFragment(['title' => 'Visible Task']);
    }
}
