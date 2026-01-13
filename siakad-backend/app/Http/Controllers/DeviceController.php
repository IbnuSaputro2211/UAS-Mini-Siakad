<?php

namespace App\Http\Controllers;

use App\Models\Device;
use App\Models\User;
use Illuminate\Http\Request;

class DeviceController extends Controller
{
    public function register(Request $request)
    {
        $data = $request->validate([
            'token' => 'required|string',
            'token_type' => 'nullable|string',
            'platform' => 'nullable|string',
        ]);

        $tokenType = $data['token_type'] ?? 'fcm';

        /** @var User|null $user */
        $user = $request->user();
        $userId = $user instanceof User ? $user->id : null;

        $device = Device::updateOrCreate(
            ['token' => $data['token']],
            ['user_id' => $userId, 'platform' => $data['platform'], 'token_type' => $tokenType, 'last_active_at' => now()]
        );

        return response()->json(['device' => $device], 201);
    }

    public function unregister(Request $request)
    {
        $data = $request->validate([
            'token' => 'required|string',
        ]);

        Device::where('token', $data['token'])->orWhere('fcm_token', $data['token'])->delete();

        return response()->json(['message' => 'Device unregistered']);
    }
}
