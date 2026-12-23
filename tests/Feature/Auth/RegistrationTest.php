<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    public function test_new_users_can_register_through_the_api(): void
    {
        $response = $this->postJson('/api/register', [
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
            'role' => 'parent',
        ]);

        $response
            ->assertCreated()
            ->assertJsonPath('message', __('messages.auth.account_created'));

        $this->assertDatabaseHas('users', [
            'email' => 'test@example.com',
            'role' => 'parent',
        ]);

        $this->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonPath('user.email', 'test@example.com');
    }

    public function test_registration_is_closed_once_an_account_exists(): void
    {
        User::factory()->create(['role' => 'teen']);

        $this->postJson('/api/register', [
            'name' => 'Sneaky Teen',
            'email' => 'sneaky@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
            'role' => 'parent',
        ])->assertForbidden();

        $this->assertDatabaseMissing('users', ['email' => 'sneaky@example.com']);
        $this->assertGuest();
    }

    public function test_the_first_account_must_be_a_parent(): void
    {
        $this->postJson('/api/register', [
            'name' => 'Teen',
            'email' => 'teen@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
            'role' => 'teen',
        ])->assertUnprocessable()->assertJsonValidationErrors('role');
    }
}
