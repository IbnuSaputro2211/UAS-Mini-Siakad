<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate([
            'nim' => 'required|string',
            'password' => 'required|string',
        ]);

        $user = User::where('nim', $data['nim'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['nim' => ['The provided credentials are incorrect.']]);
        }

        $token = $user->createToken('api-token')->plainTextToken;

        return response()->json([
            'success' => true,
            'token' => $token,
            'user' => $user,
            'force_change_password' => (bool) $user->must_change_password,
        ]);
    }

    public function register(Request $request)
    {
        $data = $request->validate([
            'nim' => 'required|string|unique:users,nim',
            'email' => 'required|email|unique:users,email',
            'name' => 'nullable|string',
            'kelas' => 'required|string|in:R,NR',
        ]);

        $password = bcrypt($data['nim']);

        $user = User::create([
            'nim' => $data['nim'],
            'email' => $data['email'],
            'name' => $data['name'] ?? "User {$data['nim']}",
            'password' => $password,
            'must_change_password' => true,
            'role' => 'mahasiswa',
            'kelas' => $data['kelas'],
        ]);

        return response()->json([ 'success' => true, 'message' => 'Registrasi berhasil, silakan login' ], 201);
    }

    public function logout(Request $request)
    {
        /** @var User|null $user */
        $user = $request->user();
        /** @var PersonalAccessToken|null $token */
        $token = $user?->currentAccessToken();
        $token?->delete();

        return response()->json(['message' => 'Logged out']);
    }

    public function me(Request $request)
    {
        return response()->json($request->user());
    }

    public function changePassword(Request $request)
    {
        $data = $request->validate([
            'old_password' => 'required|string',
            'password' => 'required|string|min:6|confirmed',
        ]);

        /** @var User|null $user */
        $user = $request->user();

        if (! Hash::check($data['old_password'], $user->password)) {
            throw ValidationException::withMessages(['old_password' => ['Old password is incorrect.']]);
        }

        // disallow new password same as NIM
        if ($data['password'] === $user->nim) {
            throw ValidationException::withMessages(['password' => ['New password cannot be the same as your NIM.']]);
        }

        // minimal length 8
        if (strlen($data['password']) < 8) {
            throw ValidationException::withMessages(['password' => ['Password must be at least 8 characters.']]);
        }

        $user->password = Hash::make($data['password']);
        $user->must_change_password = false;
        $user->save();

        return response()->json(['message' => 'Password changed']);
    }
}
