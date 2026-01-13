<?php

namespace App\Http\Controllers;

use App\Models\NotificationSetting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class NotificationSettingController extends Controller
{
    public function index(Request $request)
    {
        /** @var User|null $user */
        $user = $request->user();
        $setting = NotificationSetting::firstOrCreate(
            ['user_id' => $user->id],
            ['morning_time' => '06:00:00', 'afternoon_time' => '15:00:00', 'enabled' => true]
        );

        return response()->json($setting);
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'morning_time' => 'nullable|date_format:H:i',
            'afternoon_time' => 'nullable|date_format:H:i',
            'enabled' => 'nullable|boolean',
        ]);

        /** @var User|null $user */
        $user = $request->user();

        $setting = NotificationSetting::firstOrCreate(['user_id' => $user->id]);
        $setting->fill($data);
        $setting->save();

        return response()->json($setting);
    }
}
