<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Sleep;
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

    public function test_registration_is_refused_when_another_account_is_created_meanwhile(): void
    {
        $otherParent = User::factory()->make(['role' => 'parent', 'email' => 'first@example.com']);

        Hash::partialMock()
            ->shouldReceive('make')
            ->once()
            ->andReturnUsing(function () use ($otherParent): string {
                $otherParent->save();

                return 'hashed-password';
            });

        $this->postJson('/api/register', $this->secondParentPayload())->assertForbidden();

        $this->assertSame(['first@example.com'], User::query()->pluck('email')->all());
        $this->assertGuest();
    }

    public function test_no_account_is_created_while_another_registration_holds_the_lock(): void
    {
        Sleep::fake(syncWithCarbon: true);
        Cache::lock('first-account-registration', 60)->get();

        $this->postJson('/api/register', $this->secondParentPayload())->assertServerError();

        $this->assertDatabaseCount('users', 0);
        $this->assertGuest();
    }

    /**
     * @return array<string, string>
     */
    private function secondParentPayload(): array
    {
        return [
            'name' => 'Second Parent',
            'email' => 'second@example.com',
            'password' => 'password',
            'password_confirmation' => 'password',
            'role' => 'parent',
        ];
    }
}
