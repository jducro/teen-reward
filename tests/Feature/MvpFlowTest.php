<?php

namespace Tests\Feature;

use App\Models\Chore;
use App\Models\ChoreClaim;
use App\Models\Reward;
use App\Models\User;
use App\Services\UniFiService;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class MvpFlowTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutMiddleware(PreventRequestForgery::class);
        config(['services.unifi.portal_ssid' => null]);

        // Mock UniFiService for this test
        $unifiService = $this->mock(UniFiService::class);
        $unifiService
            ->shouldReceive('generateVoucher')
            ->andReturn([
                'code' => 'TEST-VOUCHER-123',
                'expires_at' => now()->addHours(1),
            ]);

        $this->app->instance(UniFiService::class, $unifiService);
    }

    public function test_parent_can_approve_a_chore_and_teen_can_redeem_a_voucher_reward(): void
    {
        $parent = User::factory()->create([
            'role' => 'parent',
            'points_balance' => 0,
        ]);

        $teen = User::factory()->create([
            'role' => 'teen',
            'points_balance' => 0,
        ]);

        $chore = Chore::factory()->create([
            'title' => 'Clean room',
            'points_value' => 15,
            'created_by' => $parent->id,
        ]);

        $reward = Reward::factory()->create([
            'name' => '1 hour internet',
            'type' => 'wifi',
            'points_cost' => 15,
            'duration_minutes' => 60,
        ]);

        $this->actingAs($teen)
            ->postJson("/api/chores/{$chore->id}/claim")
            ->assertCreated();

        $this->assertDatabaseHas('chore_claims', [
            'chore_id' => $chore->id,
            'user_id' => $teen->id,
            'status' => 'pending',
        ]);

        $claim = ChoreClaim::first();

        $this->actingAs($parent)
            ->postJson("/api/claims/{$claim->id}/approve")
            ->assertOk();

        $teen->refresh();
        $this->assertSame(15, $teen->points_balance);

        $this->actingAs($teen)
            ->postJson("/api/rewards/{$reward->id}/redeem")
            ->assertCreated();

        $this->assertDatabaseHas('reward_redemptions', [
            'user_id' => $teen->id,
            'reward_id' => $reward->id,
            'status' => 'fulfilled',
        ]);

        $this->assertDatabaseHas('reward_redemptions', [
            'user_id' => $teen->id,
            'reward_id' => $reward->id,
            'voucher_code' => 'TEST-VOUCHER-123',
            'unifi_sync_status' => 'synced',
        ]);
    }

    public function test_parent_can_create_claim_for_teen_with_immediate_approval(): void
    {
        $parent = User::factory()->create([
            'role' => 'parent',
            'points_balance' => 0,
        ]);

        $teen = User::factory()->create([
            'role' => 'teen',
            'points_balance' => 0,
        ]);

        $chore = Chore::factory()->create([
            'title' => 'Wash dishes',
            'points_value' => 10,
            'created_by' => $parent->id,
        ]);

        $this->actingAs($parent)
            ->postJson("/api/chores/{$chore->id}/claim-for-teen", [
                'teen_id' => $teen->id,
            ])
            ->assertCreated()
            ->assertJsonPath('message', trans_choice('messages.claim.points_given', 10, ['teen' => $teen->name]));

        $this->assertDatabaseHas('chore_claims', [
            'chore_id' => $chore->id,
            'user_id' => $teen->id,
            'status' => 'approved',
            'points_awarded' => 10,
        ]);

        $teen->refresh();
        $this->assertSame(10, $teen->points_balance);
    }

    #[DataProvider('givenPoints')]
    public function test_the_message_agrees_with_the_number_of_points_given(int $points, string $message): void
    {
        $this->app->setLocale('fr');
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen', 'name' => 'Alice']);
        $chore = Chore::factory()->create(['points_value' => $points, 'created_by' => $parent->id]);

        $this->actingAs($parent)
            ->postJson("/api/chores/{$chore->id}/claim-for-teen", ['teen_id' => $teen->id])
            ->assertCreated()
            ->assertJsonPath('message', $message);
    }

    /**
     * @return array<string, array{int, string}>
     */
    public static function givenPoints(): array
    {
        return [
            'one' => [1, '1 jeton donné à Alice.'],
            'several' => [10, '10 jetons donnés à Alice.'],
        ];
    }

    public function test_parent_cannot_create_claim_twice_for_same_period(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $chore = Chore::factory()->create([
            'points_value' => 10,
            'created_by' => $parent->id,
        ]);

        $this->actingAs($parent)
            ->postJson("/api/chores/{$chore->id}/claim-for-teen", [
                'teen_id' => $teen->id,
            ])
            ->assertCreated();

        $this->actingAs($parent)
            ->postJson("/api/chores/{$chore->id}/claim-for-teen", [
                'teen_id' => $teen->id,
            ])
            ->assertUnprocessable();
    }

    public function test_unlimited_chore_can_be_claimed_repeatedly_by_the_same_teen(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $chore = Chore::factory()->create([
            'points_value' => 10,
            'recurrence_type' => 'none',
            'created_by' => $parent->id,
        ]);

        $this->actingAs($parent)
            ->postJson("/api/chores/{$chore->id}/claim-for-teen", ['teen_id' => $teen->id])
            ->assertCreated();

        $this->actingAs($parent)
            ->postJson("/api/chores/{$chore->id}/claim-for-teen", ['teen_id' => $teen->id])
            ->assertCreated();

        $this->actingAs($parent)
            ->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonPath("availableChoresByTeen.{$teen->id}.0.id", $chore->id);

        $teen->refresh();
        $this->assertSame(20, $teen->points_balance);
        $this->assertDatabaseCount('chore_claims', 2);
    }

    public function test_only_parent_can_create_claim_for_teen(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $other_teen = User::factory()->create(['role' => 'teen']);

        $chore = Chore::factory()->create([
            'points_value' => 10,
            'created_by' => $parent->id,
        ]);

        $this->actingAs($teen)
            ->postJson("/api/chores/{$chore->id}/claim-for-teen", [
                'teen_id' => $other_teen->id,
            ])
            ->assertForbidden();
    }

    public function test_parent_must_provide_valid_teen_id(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $chore = Chore::factory()->create([
            'points_value' => 10,
            'created_by' => $parent->id,
        ]);

        $this->actingAs($parent)
            ->postJson("/api/chores/{$chore->id}/claim-for-teen", [
                'teen_id' => 99999,
            ])
            ->assertUnprocessable();
    }

    public function test_a_claim_awards_its_points_only_once(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 0]);
        $chore = Chore::factory()->create(['points_value' => 15, 'created_by' => $parent->id]);
        $claim = ChoreClaim::query()->create([
            'chore_id' => $chore->id,
            'user_id' => $teen->id,
            'period_start' => now()->startOfWeek()->toDateString(),
            'status' => 'pending',
        ]);

        $this->actingAs($parent)->postJson("/api/claims/{$claim->id}/approve")->assertOk();
        $this->actingAs($parent)->postJson("/api/claims/{$claim->id}/approve")->assertUnprocessable();
        $this->actingAs($parent)->postJson("/api/claims/{$claim->id}/reject")->assertUnprocessable();

        $this->assertSame(15, $teen->fresh()->points_balance);
        $this->assertSame('approved', $claim->fresh()->status);
    }

    public function test_a_daily_chore_becomes_available_to_the_teen_again_the_next_day(): void
    {
        $this->travelTo('2026-12-22 12:00:00');
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $chore = Chore::factory()->create(['recurrence_type' => 'daily', 'created_by' => $parent->id]);

        $this->actingAs($teen)->postJson("/api/chores/{$chore->id}/claim")->assertCreated();
        $this->getJson('/api/bootstrap')->assertJsonPath('chores.0.currentClaimStatus', 'pending');

        $this->actingAs($parent)->postJson('/api/claims/'.ChoreClaim::query()->value('id').'/approve')->assertOk();
        $this->actingAs($teen->fresh())->getJson('/api/bootstrap')->assertJsonPath('chores.0.currentClaimStatus', 'approved');

        $this->travelTo('2026-12-23 12:00:00');

        $this->getJson('/api/bootstrap')->assertJsonPath('chores.0.currentClaimStatus', null);
        $this->postJson("/api/chores/{$chore->id}/claim")->assertCreated();
    }

    public function test_a_teen_can_try_a_rejected_chore_again_and_sees_why_it_was_rejected(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 0]);
        $chore = Chore::factory()->create(['points_value' => 15, 'created_by' => $parent->id]);

        $this->actingAs($teen)->postJson("/api/chores/{$chore->id}/claim")->assertCreated();
        $firstClaim = ChoreClaim::query()->sole();
        $this->getJson('/api/bootstrap')->assertJsonPath('stats.availableChores', 0);

        $this->actingAs($parent)
            ->postJson("/api/claims/{$firstClaim->id}/reject", ['reason' => 'Le sol est encore sale.'])
            ->assertOk();
        $this->getJson('/api/bootstrap')->assertJsonPath("availableChoresByTeen.{$teen->id}.0.id", $chore->id);

        $this->actingAs($teen)->getJson('/api/bootstrap')
            ->assertJsonPath('stats.availableChores', 1)
            ->assertJsonPath('chores.0.currentClaimStatus', 'rejected')
            ->assertJsonPath('chores.0.rejectionReason', 'Le sol est encore sale.');
        $this->getJson('/api/claims')->assertJsonPath('data.0.rejectionReason', 'Le sol est encore sale.');

        $this->postJson("/api/chores/{$chore->id}/claim")->assertCreated();
        $this->getJson('/api/bootstrap')
            ->assertJsonPath('chores.0.currentClaimStatus', 'pending')
            ->assertJsonPath('chores.0.rejectionReason', null);
        $this->postJson("/api/chores/{$chore->id}/claim")->assertUnprocessable();

        $secondClaim = ChoreClaim::query()->where('status', 'pending')->sole();
        $this->actingAs($parent)->postJson("/api/claims/{$secondClaim->id}/approve")->assertOk();
        $this->assertSame(15, $teen->fresh()->points_balance);
    }

    public function test_the_rejection_reason_is_optional_and_limited(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $chore = Chore::factory()->create(['created_by' => $parent->id]);
        $claim = ChoreClaim::query()->create([
            'chore_id' => $chore->id,
            'user_id' => $teen->id,
            'period_start' => now()->startOfWeek()->toDateString(),
            'status' => 'pending',
        ]);

        $this->actingAs($teen)->postJson("/api/claims/{$claim->id}/reject")->assertForbidden();
        $this->actingAs($parent)
            ->postJson("/api/claims/{$claim->id}/reject", ['reason' => str_repeat('a', 256)])
            ->assertJsonValidationErrorFor('reason');
        $this->postJson("/api/claims/{$claim->id}/reject")->assertOk();

        $this->assertSame('rejected', $claim->fresh()->status);
        $this->assertNull($claim->fresh()->rejection_reason);
    }

    public function test_deleting_a_chore_or_reward_keeps_the_history(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen', 'points_balance' => 100]);
        $chore = Chore::factory()->create(['title' => 'Wash dishes', 'created_by' => $parent->id]);
        $reward = Reward::factory()->physical()->create(['name' => 'Movie night']);

        $this->actingAs($teen)->postJson("/api/chores/{$chore->id}/claim")->assertCreated();
        $this->postJson("/api/rewards/{$reward->id}/redeem")->assertCreated();

        $this->actingAs($parent)->deleteJson("/api/chores/{$chore->id}")->assertOk();
        $this->deleteJson("/api/rewards/{$reward->id}")->assertOk();

        $this->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonCount(0, 'chores')
            ->assertJsonCount(0, 'rewards');
        $this->getJson('/api/claims')->assertOk()->assertJsonPath('data.0.chore.title', 'Wash dishes');
        $this->getJson('/api/redemptions')->assertOk()->assertJsonPath('data.0.reward.name', 'Movie night');

        $this->actingAs($teen)->postJson("/api/chores/{$chore->id}/claim")->assertNotFound();
        $this->postJson("/api/rewards/{$reward->id}/redeem")->assertNotFound();
    }
}
