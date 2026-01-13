<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;

class NullFirebaseService implements FirebaseServiceInterface
{
    public function sendToTokens(array $tokens, string $title, ?string $body = null, array $data = []): array
    {
        $count = count($tokens);
        Log::info('NullFirebaseService: pretend-sending notification', [
            'tokens_count' => $count,
            'tokens' => $tokens,
            'title' => $title,
            'body' => $body,
            'data' => $data,
        ]);

        return [
            'success' => $count,
            'failure' => 0,
        ];
    }
}
