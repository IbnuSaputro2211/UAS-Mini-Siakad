<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegisterKelasTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_persists_kelas_value()
    {
        $payload = [
            'nim' => '20269999',
            'email' => 'test.kelas@example.com',
            'name' => 'Test Kelas',
            'kelas' => 'R',
        ];

        $this->postJson('/api/auth/register', $payload)
            ->assertStatus(201)
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('users', ['nim' => '20269999', 'email' => 'test.kelas@example.com', 'kelas' => 'R']);
    }

    public function test_registration_rejects_invalid_kelas()
    {
        $payload = [
            'nim' => '20269998',
            'email' => 'test.invalid@example.com',
            'name' => 'Test Invalid',
            'kelas' => 'X',
        ];

        $this->postJson('/api/auth/register', $payload)
            ->assertStatus(422);

        $this->assertDatabaseMissing('users', ['nim' => '20269998']);
    }
}
