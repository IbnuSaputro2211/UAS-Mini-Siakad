<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage; 
use App\Models\User;

class ProfileController extends Controller
{
    public function me(Request $request)
    {
        return response()->json($request->user());
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'name' => 'nullable|string|max:255',
            'email' => 'nullable|email|max:255',
            'alamat' => 'nullable|string',
            'nim' => 'nullable|string|max:50',
            'kelas' => 'nullable|string|in:R,NR',
            'foto' => 'nullable|file|image|max:5120',
        ]);

        /** @var User|null $user */
        $user = $request->user();

        if (isset($data['foto'])) {
            // Prefer Intervention for resizing, but fall back to storing original if not available
            try {
                // Use string-based checks and call_user_func to avoid static class references that cause some analyzers to flag missing libs
                /** @psalm-suppress UndefinedClass */
                /** @noinspection PhpUndefinedClassInspection */
                if (class_exists('Intervention\\Image\\ImageManagerStatic')) {
                    $img = call_user_func(['Intervention\\Image\\ImageManagerStatic', 'make'], $data['foto']->getRealPath())->resize(800, null, function ($c) {
                        $c->aspectRatio();
                        $c->upsize();
                    })->encode('jpg', 85);

                    $path = 'profiles/' . $user->id . '/' . uniqid() . '.jpg';
                    Storage::disk('public')->put($path, (string) $img);
                    // Return an absolute URL so clients don't accidentally request a relative path from the Metro bundler
                    $user->foto_url = url(Storage::url($path));
                } else {
                    $path = $data['foto']->storePublicly('profiles/' . $user->id, 'public');
                    // Return absolute URL
                    $user->foto_url = url(Storage::url($path));
                }
            } catch (\Throwable $e) {
                // Fallback: store original file
                $path = $data['foto']->storePublicly('profiles/' . $user->id, 'public');
                // Return absolute URL
                $user->foto_url = url(Storage::url($path));
            }
        }

        foreach (['name', 'email', 'alamat', 'nim', 'kelas'] as $f) {
            if (isset($data[$f])) {
                $user->$f = $data[$f];
            }
        }

        $user->save();

        return response()->json($user);
    }
}
