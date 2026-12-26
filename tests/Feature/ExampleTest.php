<?php

namespace Tests\Feature;

// use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    /**
     * A basic test example.
     */
    public function test_the_application_returns_a_successful_response(): void
    {
        $response = $this->get('/');

        $response
            ->assertOk()
            ->assertSee('id="app"', false);
    }

    public function test_every_screen_can_be_opened_from_its_address(): void
    {
        foreach (['approvals', 'tasks', 'shop', 'teens', 'devices', 'settings', 'activity'] as $page) {
            $this->get("/{$page}")->assertOk()->assertSee('id="app"', false);
        }
    }
}
