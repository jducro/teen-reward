<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    public function test_spa_shell_can_be_rendered(): void
    {
        $response = $this->get('/');

        $response
            ->assertOk()
            ->assertSee('id="app"', false);
    }

    public function test_users_can_authenticate_using_the_api(): void
    {
        $user = User::factory()->create();

        $response = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $response
            ->assertOk()
            ->assertJsonPath('message', __('messages.auth.logged_in'));

        $this->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonPath('user.email', $user->email);
    }

    public function test_remembered_users_stay_signed_in_after_their_session_expires(): void
    {
        $user = User::factory()->create();
        $recallerName = Auth::guard('web')->getRecallerName();

        $recaller = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'password',
            'remember' => true,
        ])->assertOk()->getCookie($recallerName);

        $this->assertNotNull($recaller);

        $this->flushSession();
        Auth::forgetGuards();

        $this->withCredentials()
            ->withCookie($recallerName, $recaller->getValue())
            ->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonPath('user.email', $user->email);
    }

    public function test_users_who_opt_out_are_not_remembered(): void
    {
        $user = User::factory()->create();

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'password',
            'remember' => false,
        ])->assertOk()->assertCookieMissing(Auth::guard('web')->getRecallerName());

        $this->flushSession();
        Auth::forgetGuards();

        $this->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonPath('user', null);
    }

    public function test_users_can_not_authenticate_with_invalid_password(): void
    {
        $user = User::factory()->create();

        $response = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'wrong-password',
        ]);

        $this->assertGuest();
        $response->assertStatus(422);
    }

    public function test_users_can_logout(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->postJson('/api/logout');

        $response
            ->assertOk()
            ->assertJsonPath('message', __('messages.auth.logged_out'));

        $this->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonPath('user', null);
    }
}
