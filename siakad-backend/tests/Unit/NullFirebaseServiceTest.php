<?php

namespace Tests\Unit;

use App\Services\NullFirebaseService;
use Tests\TestCase;

class NullFirebaseServiceTest extends TestCase
{
    public function test_send_to_tokens_returns_success_counts()
    {
        $service = new NullFirebaseService();
        $result = $service->sendToTokens(['t1', 't2'], 'Title', 'Body', ['a' => 'b']);

        $this->assertIsArray($result);
        $this->assertEquals(2, $result['success']);
        $this->assertEquals(0, $result['failure']);
    }
}
