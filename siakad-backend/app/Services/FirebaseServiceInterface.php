<?php

namespace App\Services;

interface FirebaseServiceInterface
{
    /**
     * Send push notification to multiple tokens.
     * @param array $tokens
     * @param string $title
     * @param string|null $body
     * @param array $data
     * @return array result with 'success' and 'failure' counts
     */
    public function sendToTokens(array $tokens, string $title, ?string $body = null, array $data = []): array;
}
