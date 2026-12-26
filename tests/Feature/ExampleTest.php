<?php

namespace Tests\Feature;

// use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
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

    public function test_french_messages_call_the_currency_jetons(): void
    {
        $texts = Arr::dot([
            'messages' => trans('messages', locale: 'fr'),
            'portal' => trans('portal', locale: 'fr'),
            'fields' => trans('validation.attributes', locale: 'fr'),
        ]);

        $this->assertNotEmpty($texts);
        $this->assertSame([], preg_grep('/(?<!:)\bpoints?\b/i', $texts));
        $this->assertSame('coût en jetons', $texts['fields.points_cost']);
    }
}
