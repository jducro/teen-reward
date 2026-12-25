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

    public function test_parent_can_give_a_physical_reward_without_spending_the_teens_points(): void
    {
        $parent = User::factory()->create(['role' => 'parent', 'name' => 'Dad']);
        $teen = User::factory()->create(['role' => 'teen', 'name' => 'Alice', 'points_balance' => 5]);
        $reward = Reward::factory()->physical()->create(['name' => 'Cinema', 'points_cost' => 100]);

        $this->actingAs($parent)
            ->postJson("/api/rewards/{$reward->id}/give", ['teen_id' => $teen->id])
            ->assertCreated()
            ->assertJsonPath('message', __('messages.reward.given', ['reward' => 'Cinema', 'teen' => 'Alice']));

        $this->assertSame(5, $teen->fresh()->points_balance);

        foreach ([$parent, $teen] as $viewer) {
            $this->actingAs($viewer)->getJson('/api/redemptions')
                ->assertJsonCount(1, 'data')
                ->assertJsonPath('data.0.status', 'fulfilled')
                ->assertJsonPath('data.0.reward.name', 'Cinema')
                ->assertJsonPath('data.0.user.name', 'Alice')
                ->assertJsonPath('data.0.givenBy.name', 'Dad');
            $this->getJson('/api/bootstrap')->assertJsonPath('stats.rewardsRedeemed', 0);
        }
    }

    public function test_a_given_reward_stays_in_the_history_when_the_giver_is_deleted(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $reward = Reward::factory()->physical()->create();
        $this->actingAs($parent)->postJson("/api/rewards/{$reward->id}/give", ['teen_id' => $teen->id])->assertCreated();

        $parent->delete();

        $this->actingAs($teen)->getJson('/api/redemptions')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.givenBy', null);
    }

    public function test_a_wifi_reward_cannot_be_given(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $reward = Reward::factory()->create();

        $this->actingAs($parent)
            ->postJson("/api/rewards/{$reward->id}/give", ['teen_id' => $teen->id])
            ->assertUnprocessable()
            ->assertJsonPath('message', __('messages.reward.only_physical_given'));

        $this->assertDatabaseEmpty('reward_redemptions');
    }

    public function test_a_reward_can_only_be_given_by_a_parent_to_a_teen(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $reward = Reward::factory()->physical()->create();
        $url = "/api/rewards/{$reward->id}/give";

        $this->actingAs($teen)->postJson($url, ['teen_id' => $teen->id])->assertForbidden();
        $this->actingAs($parent)->postJson($url, ['teen_id' => $parent->id])->assertJsonValidationErrors('teen_id');
        $this->actingAs($parent)->postJson($url)->assertJsonValidationErrors('teen_id');

        $reward->delete();
        $this->actingAs($parent)->postJson($url, ['teen_id' => $teen->id])->assertNotFound();

        $this->assertDatabaseEmpty('reward_redemptions');
    }
}
