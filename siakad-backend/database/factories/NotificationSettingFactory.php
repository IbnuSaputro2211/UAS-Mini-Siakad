<?php

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\NotificationSetting> */
class NotificationSettingFactory extends Factory
{
    public function definition(): array
    {
        return [
            'morning_time' => '06:00:00',
            'afternoon_time' => '15:00:00',
            'enabled' => true,
        ];
    }
}
