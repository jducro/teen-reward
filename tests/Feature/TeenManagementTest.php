<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

class TeenManagementTest extends TestCase
{
    public function test_parent_can_survey_teen_accounts_and_points_from_bootstrap_payload(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);

        $teenOne = User::factory()->create([
            'name' => 'Alex Teen',
            'role' => 'teen',
            'points_balance' => 35,
        ]);
        $teenTwo = User::factory()->create([
            'name' => 'Zoey Teen',
            'role' => 'teen',
            'points_balance' => 90,
        ]);

        $response = $this->actingAs($parent)->getJson('/api/bootstrap');

        $response
            ->assertOk()
            ->assertJsonFragment([
                'id' => $teenOne->id,
                'name' => 'Alex Teen',
                'email' => $teenOne->email,
                'pointsBalance' => 35,
            ])
            ->assertJsonFragment([
                'id' => $teenTwo->id,
                'name' => 'Zoey Teen',
                'email' => $teenTwo->email,
                'pointsBalance' => 90,
            ]);
    }

    public function test_parent_can_update_a_teen_points_balance(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create([
            'role' => 'teen',
            'points_balance' => 10,
        ]);

        $this->actingAs($parent)
            ->putJson("/api/teens/{$teen->id}", [
                'name' => 'Teen Updated',
                'email' => 'teen-updated@example.com',
                'points_balance' => 125,
                'password' => 'new-password-123',
                'password_confirmation' => 'new-password-123',
            ])
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen.updated'));

        $this->assertDatabaseHas('users', [
            'id' => $teen->id,
            'name' => 'Teen Updated',
            'email' => 'teen-updated@example.com',
            'points_balance' => 125,
        ]);
    }

    public function test_non_parent_cannot_manage_teen_points(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $otherTeen = User::factory()->create([
            'role' => 'teen',
            'points_balance' => 15,
        ]);

        $this->actingAs($teen)
            ->postJson('/api/teens', [
                'name' => 'No Access Teen',
                'email' => 'no-access-teen@example.com',
                'points_balance' => 50,
                'password' => 'password-123',
                'password_confirmation' => 'password-123',
            ])
            ->assertStatus(403);

        $this->actingAs($teen)
            ->putJson("/api/teens/{$otherTeen->id}", [
                'name' => 'Still No Access',
                'email' => 'still-no-access@example.com',
                'points_balance' => 99,
            ])
            ->assertStatus(403);

        $this->actingAs($teen)
            ->patchJson("/api/teens/{$otherTeen->id}/points", [
                'points_balance' => 99,
            ])
            ->assertStatus(403);
    }

    public function test_parent_can_create_a_teen_account(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);

        $this->actingAs($parent)
            ->postJson('/api/teens', [
                'name' => 'New Teen',
                'email' => 'new-teen@example.com',
                'points_balance' => 20,
                'password' => 'password-123',
                'password_confirmation' => 'password-123',
            ])
            ->assertCreated()
            ->assertJsonPath('message', __('messages.teen.created'));

        $this->assertDatabaseHas('users', [
            'name' => 'New Teen',
            'email' => 'new-teen@example.com',
            'role' => 'teen',
            'points_balance' => 20,
        ]);
    }

    public function test_parent_can_delete_a_teen_account(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);

        $this->actingAs($parent)
            ->deleteJson("/api/teens/{$teen->id}")
            ->assertOk()
            ->assertJsonPath('message', __('messages.teen.deleted'));

        $this->assertDatabaseMissing('users', [
            'id' => $teen->id,
        ]);
    }

    public function test_non_parent_cannot_delete_teen(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $otherTeen = User::factory()->create(['role' => 'teen']);

        $this->actingAs($teen)
            ->deleteJson("/api/teens/{$otherTeen->id}")
            ->assertStatus(403);

        $this->assertDatabaseHas('users', [
            'id' => $otherTeen->id,
        ]);
    }

    public function test_parent_cannot_delete_non_teen_user(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $otherParent = User::factory()->create(['role' => 'parent']);

        $this->actingAs($parent)
            ->deleteJson("/api/teens/{$otherParent->id}")
            ->assertStatus(404);

        $this->assertDatabaseHas('users', [
            'id' => $otherParent->id,
        ]);
    }

    public function test_parent_can_create_teens_who_do_not_sign_in(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);

        foreach (['Leo', 'Mia'] as $name) {
            $this->actingAs($parent)
                ->postJson('/api/teens', ['name' => $name, 'email' => '', 'points_balance' => 5, 'password' => '', 'password_confirmation' => ''])
                ->assertCreated();
        }

        $this->assertSame(2, User::query()->where('role', 'teen')->whereNull('email')->whereNull('password')->count());
        $this->getJson('/api/bootstrap')->assertJsonFragment(['name' => 'Leo', 'email' => null, 'pointsBalance' => 5]);
    }

    public function test_email_and_password_go_together(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->withoutSignIn()->create(['role' => 'teen']);
        $emailOnly = ['name' => 'Leo', 'points_balance' => 0, 'email' => 'leo@example.com'];
        $passwordOnly = ['name' => 'Leo', 'points_balance' => 0, 'email' => null, 'password' => 'password-123', 'password_confirmation' => 'password-123'];

        $this->actingAs($parent);
        $this->postJson('/api/teens', $emailOnly)->assertJsonValidationErrors('password');
        $this->postJson('/api/teens', $passwordOnly)->assertJsonValidationErrors('email');
        $this->putJson("/api/teens/{$teen->id}", $emailOnly)->assertJsonValidationErrors('password');
        $this->putJson("/api/teens/{$teen->id}", $passwordOnly)->assertJsonValidationErrors('email');
        $this->putJson("/api/teens/{$teen->id}", ['name' => 'Leo', 'points_balance' => 0])->assertJsonValidationErrors('email');

        $this->assertNull($teen->fresh()->email);
    }

    public function test_parent_can_let_a_managed_teen_sign_in_later(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->withoutSignIn()->create(['role' => 'teen', 'points_balance' => 40]);

        $this->actingAs($parent)->putJson("/api/teens/{$teen->id}", [
            'name' => 'Leo', 'points_balance' => 40, 'email' => 'leo@example.com',
            'password' => 'password-123', 'password_confirmation' => 'password-123',
        ])->assertOk();

        $this->assertTrue(Auth::validate(['email' => 'leo@example.com', 'password' => 'password-123']));
        $this->assertSame(40, $teen->fresh()->points_balance);
    }

    public function test_removing_the_email_removes_every_way_to_sign_in_but_keeps_the_points(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 40]);
        $teen->passkeys()->create(['name' => 'Phone', 'credential_id' => 'credential', 'credential' => ['id' => 'credential']]);

        $this->actingAs($parent)
            ->putJson("/api/teens/{$teen->id}", ['name' => $teen->name, 'email' => '', 'points_balance' => 40])
            ->assertOk();

        $teen->refresh();
        $this->assertNull($teen->email);
        $this->assertNull($teen->password);
        $this->assertNull($teen->remember_token);
        $this->assertSame(0, $teen->passkeys()->count());
        $this->assertSame(40, $teen->points_balance);
    }
}
