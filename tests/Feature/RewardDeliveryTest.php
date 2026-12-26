<?php

namespace Tests\Feature;

use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\User;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class RewardDeliveryTest extends TestCase
{
    private User $parent;

    private User $teen;

    private Reward $reward;

    protected function setUp(): void
    {
        parent::setUp();

        $this->parent = User::factory()->create(['role' => 'parent']);
        $this->teen = User::factory()->create(['role' => 'teen', 'name' => 'Alice', 'points_balance' => 100]);
        $this->reward = Reward::factory()->physical()->create(['name' => 'Cinema', 'points_cost' => 60, 'frequency' => 'monthly']);
    }

    public function test_a_parent_sees_what_teens_redeemed_until_it_is_handed_over(): void
    {
        $redemption = $this->redeemAsTeen();

        $this->getJson('/api/bootstrap')
            ->assertJsonPath('redemptionsToDeliver', [])
            ->assertJsonPath('stats.rewardsRedeemed', 1);
        $this->getJson('/api/redemptions')->assertJsonPath('data.0.status', 'awaiting_delivery');

        $this->actingAs($this->parent)->getJson('/api/bootstrap')
            ->assertJsonCount(1, 'redemptionsToDeliver')
            ->assertJsonPath('redemptionsToDeliver.0.id', $redemption->id)
            ->assertJsonPath('redemptionsToDeliver.0.pointsSpent', 60)
            ->assertJsonPath('redemptionsToDeliver.0.user.name', 'Alice')
            ->assertJsonPath('redemptionsToDeliver.0.reward.name', 'Cinema');

        $this->postJson("/api/redemptions/{$redemption->id}/deliver")
            ->assertOk()
            ->assertJsonPath('message', __('messages.redemption.delivered'));

        $this->assertSame('fulfilled', $redemption->fresh()->status);
        $this->assertSame(40, $this->teen->fresh()->points_balance);
        $this->getJson('/api/bootstrap')
            ->assertJsonPath('redemptionsToDeliver', [])
            ->assertJsonPath('stats.rewardsRedeemed', 1);
    }

    public function test_cancelling_gives_back_the_points_paid_and_the_use_of_the_limit(): void
    {
        $redemption = $this->redeemAsTeen();
        $this->reward->update(['points_cost' => 90]);

        $this->actingAs($this->parent)->postJson("/api/redemptions/{$redemption->id}/cancel")
            ->assertOk()
            ->assertJsonPath('message', __('messages.redemption.cancelled', ['points' => 60, 'teen' => 'Alice']));

        $this->assertSame('cancelled', $redemption->fresh()->status);
        $this->assertSame(100, $this->teen->fresh()->points_balance);
        $this->getJson('/api/bootstrap')
            ->assertJsonPath('redemptionsToDeliver', [])
            ->assertJsonPath('stats.rewardsRedeemed', 0);

        $this->actingAs($this->teen)->postJson("/api/rewards/{$this->reward->id}/redeem")->assertCreated();
    }

    public function test_a_reward_deleted_since_can_still_be_cancelled(): void
    {
        $redemption = $this->redeemAsTeen();
        $this->reward->delete();

        $this->actingAs($this->parent)->getJson('/api/bootstrap')->assertJsonPath('redemptionsToDeliver.0.reward.name', 'Cinema');
        $this->postJson("/api/redemptions/{$redemption->id}/cancel")->assertOk();

        $this->assertSame(100, $this->teen->fresh()->points_balance);
    }

    public function test_a_reward_redeemed_by_a_parent_counts_as_handed_over(): void
    {
        $this->actingAs($this->parent)
            ->postJson("/api/rewards/{$this->reward->id}/redeem-for-teen", ['teen_id' => $this->teen->id])
            ->assertCreated();

        $this->assertDatabaseHas('reward_redemptions', ['status' => 'fulfilled', 'points_spent' => 60]);
        $this->getJson('/api/bootstrap')->assertJsonPath('redemptionsToDeliver', []);
    }

    /**
     * @return array<string, array{string, string}>
     */
    public static function handledTwice(): array
    {
        return [
            'cancelled twice' => ['cancel', 'cancel'],
            'cancelled once handed over' => ['deliver', 'cancel'],
            'handed over once cancelled' => ['cancel', 'deliver'],
        ];
    }

    #[DataProvider('handledTwice')]
    public function test_a_redemption_is_handled_only_once(string $first, string $second): void
    {
        $redemption = $this->redeemAsTeen();
        $this->actingAs($this->parent)->postJson("/api/redemptions/{$redemption->id}/{$first}")->assertOk();
        $balance = $this->teen->fresh()->points_balance;

        $this->postJson("/api/redemptions/{$redemption->id}/{$second}")
            ->assertUnprocessable()
            ->assertJsonPath('message', __('messages.redemption.already_handled'));

        $this->assertSame($balance, $this->teen->fresh()->points_balance);
    }

    public function test_only_a_parent_can_handle_a_redemption(): void
    {
        $redemption = $this->redeemAsTeen();

        $this->postJson("/api/redemptions/{$redemption->id}/deliver")->assertForbidden();
        $this->postJson("/api/redemptions/{$redemption->id}/cancel")->assertForbidden();

        $this->assertSame('awaiting_delivery', $redemption->fresh()->status);
        $this->assertSame(40, $this->teen->fresh()->points_balance);
    }

    private function redeemAsTeen(): RewardRedemption
    {
        $this->actingAs($this->teen)->postJson("/api/rewards/{$this->reward->id}/redeem")->assertCreated();

        return RewardRedemption::query()->sole();
    }
}
