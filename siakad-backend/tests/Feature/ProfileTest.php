<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_get_profile()
    {
        $user = User::factory()->create(['nim' => '20260020']);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/profile');

        $response->assertStatus(200)->assertJsonFragment(['nim' => '20260020']);
    }

    public function test_update_profile_with_photo()
    {
        Storage::fake('public');

        $user = User::factory()->create(['nim' => '20260021']);

        $file = UploadedFile::fake()->image('avatar.jpg');

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/profile', [
            'name' => 'Nama Baru',
            'foto' => $file,
        ]);

        $response->assertStatus(200)->assertJsonFragment(['name' => 'Nama Baru']);

        $this->assertNotNull($response->json('foto_url'));
    }
}
