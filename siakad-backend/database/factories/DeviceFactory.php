<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Device> */
class DeviceFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => null,
            'fcm_token' => 'fcm-' . $this->faker->unique()->lexify('?????-####'),
            'token' => null,
            'token_type' => 'fcm',
            'platform' => 'android',
            'last_active_at' => now(),
        ];
    }
}
