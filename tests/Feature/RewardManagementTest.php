<?php

namespace Tests\Feature;

use App\Models\Reward;
use App\Models\User;
use Tests\TestCase;

class RewardManagementTest extends TestCase
{
    public function test_parent_can_create_edit_and_delete_reward(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);

        $this->actingAs($parent)
            ->postJson('/api/rewards', [
                'name' => 'Screen time 30 min',
                'type' => 'wifi',
                'points_cost' => 60,
                'duration_minutes' => 30,
                'emoji' => '📺',
            ])
            ->assertCreated();

        $this->assertDatabaseHas('rewards', ['name' => 'Screen time 30 min', 'points_cost' => 60, 'emoji' => '📺', 'type' => 'wifi']);

        $reward = Reward::first();

        $this->actingAs($parent)
            ->putJson("/api/rewards/{$reward->id}", [
                'name' => 'Movie night',
                'type' => 'physical',
                'points_cost' => 120,
                'emoji' => '🎬',
            ])
            ->assertOk();

        $this->assertDatabaseHas('rewards', ['name' => 'Movie night', 'points_cost' => 120, 'emoji' => '🎬', 'type' => 'physical']);

        $this->actingAs($parent)
            ->deleteJson("/api/rewards/{$reward->id}")
            ->assertOk();

        $this->assertSoftDeleted($reward);
    }

    public function test_teen_cannot_access_reward_management(): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $reward = Reward::factory()->create();

        $this->actingAs($teen)
            ->postJson('/api/rewards', [
                'name' => 'Nope',
                'type' => 'wifi',
                'points_cost' => 20,
                'duration_minutes' => 10,
            ])
            ->assertStatus(403);

        $this->actingAs($teen)
            ->putJson("/api/rewards/{$reward->id}", [
                'name' => 'Nope update',
                'type' => 'wifi',
                'points_cost' => 25,
                'duration_minutes' => 10,
            ])
            ->assertStatus(403);

        $this->actingAs($teen)
            ->deleteJson("/api/rewards/{$reward->id}")
            ->assertStatus(403);
    }

    public function test_parent_can_spend_a_teens_points_on_a_physical_reward(): void
    {
        $parent = User::factory()->create(['role' => 'parent', 'points_balance' => 0]);
        $teen = User::factory()->create(['role' => 'teen', 'name' => 'Alice', 'points_balance' => 120]);
        $reward = Reward::factory()->physical()->create(['name' => 'Cinema', 'points_cost' => 100]);

        $this->actingAs($parent)
            ->postJson("/api/rewards/{$reward->id}/redeem-for-teen", ['teen_id' => $teen->id])
            ->assertCreated()
            ->assertJsonPath('message', __('messages.reward.redeemed_for_teen', ['reward' => 'Cinema', 'teen' => 'Alice']));

        $this->assertSame(20, $teen->fresh()->points_balance);
        $this->assertSame(0, $parent->fresh()->points_balance);

        $this->actingAs($teen)->getJson('/api/redemptions')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.status', 'fulfilled')
            ->assertJsonPath('data.0.reward.name', 'Cinema');
        $this->getJson('/api/bootstrap')->assertJsonPath('stats.rewardsRedeemed', 1);
    }

    public function test_parent_cannot_spend_points_the_teen_does_not_have(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 99]);
        $reward = Reward::factory()->physical()->create(['points_cost' => 100]);

        $this->actingAs($parent)
            ->postJson("/api/rewards/{$reward->id}/redeem-for-teen", ['teen_id' => $teen->id])
            ->assertUnprocessable()
            ->assertJsonPath('message', __('messages.reward.teen_not_enough_points'));

        $this->assertSame(99, $teen->fresh()->points_balance);
        $this->assertDatabaseEmpty('reward_redemptions');
    }

    public function test_a_wifi_reward_cannot_be_redeemed_for_a_teen(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->create();

        $this->actingAs($parent)
            ->postJson("/api/rewards/{$reward->id}/redeem-for-teen", ['teen_id' => $teen->id])
            ->assertUnprocessable()
            ->assertJsonPath('message', __('messages.reward.only_physical_for_teen'));

        $this->assertSame(100, $teen->fresh()->points_balance);
        $this->assertDatabaseEmpty('reward_redemptions');
    }

    public function test_only_a_parent_can_redeem_for_a_teen(): void
    {
        $parent = User::factory()->create(['role' => 'parent', 'points_balance' => 100]);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $sibling = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $reward = Reward::factory()->physical()->create();
        $url = "/api/rewards/{$reward->id}/redeem-for-teen";

        $this->actingAs($teen)->postJson($url, ['teen_id' => $sibling->id])->assertForbidden();
        $this->actingAs($parent)->postJson($url, ['teen_id' => $parent->id])->assertJsonValidationErrors('teen_id');
        $this->actingAs($parent)->postJson($url)->assertJsonValidationErrors('teen_id');

        $reward->delete();
        $this->actingAs($parent)->postJson($url, ['teen_id' => $teen->id])->assertNotFound();

        $this->assertDatabaseEmpty('reward_redemptions');
    }

    public function test_rewards_are_listed_from_the_cheapest(): void
    {
        foreach (['Park' => 300, 'Pizza' => 20, 'Movie' => 80, 'Cake' => 80] as $name => $cost) {
            Reward::factory()->physical()->create(['name' => $name, 'points_cost' => $cost]);
        }

        foreach (['parent', 'teen'] as $role) {
            $rewards = $this->actingAs(User::factory()->create(['role' => $role]))->getJson('/api/bootstrap')->json('rewards');

            $this->assertSame(['Pizza', 'Cake', 'Movie', 'Park'], array_column($rewards, 'name'));
        }
    }
}
