<?php

namespace Tests\Feature;

use App\Models\Chore;
use App\Models\ChoreClaim;
use App\Models\Reward;
use App\Models\RewardRedemption;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ActivityHistoryTest extends TestCase
{
    /**
     * @return array<string, array{string}>
     */
    public static function histories(): array
    {
        return ['claims' => ['claims'], 'redemptions' => ['redemptions']];
    }

    #[DataProvider('histories')]
    public function test_history_is_served_twenty_at_a_time_newest_first(string $history): void
    {
        $teen = User::factory()->create(['role' => 'teen']);
        $ids = $this->createHistory($history, $teen, 45);
        $this->actingAs($teen);

        $firstPage = $this->getJson("/api/{$history}")->assertOk()->assertJsonCount(20, 'data');
        $newerIds = $this->createHistory($history, $teen, 1);
        $secondPage = $this->getJson("/api/{$history}?cursor=".$firstPage->json('nextCursor'))->assertOk()->assertJsonCount(20, 'data');
        $lastPage = $this->getJson("/api/{$history}?cursor=".$secondPage->json('nextCursor'))
            ->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('nextCursor', null);

        $servedIds = collect([$firstPage, $secondPage, $lastPage])->flatMap(fn ($page) => $page->json('data.*.id'))->all();
        $this->assertSame(array_reverse($ids), $servedIds);
        $this->getJson("/api/{$history}")->assertJsonPath('data.0.id', $newerIds[0]);
    }

    #[DataProvider('histories')]
    public function test_a_parent_sees_every_teen_and_can_filter_by_teen(string $history): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $alice = User::factory()->create(['role' => 'teen', 'name' => 'Alice']);
        $bob = User::factory()->create(['role' => 'teen', 'name' => 'Bob']);
        $this->createHistory($history, $alice, 2);
        $this->createHistory($history, $bob, 1);
        $this->actingAs($parent);

        $this->assertSame(['Bob', 'Alice', 'Alice'], $this->getJson("/api/{$history}")->assertOk()->json('data.*.user.name'));
        $this->assertSame(['Alice', 'Alice'], $this->getJson("/api/{$history}?teen_id={$alice->id}")->assertOk()->json('data.*.user.name'));
        $this->getJson("/api/{$history}?teen_id={$parent->id}")->assertUnprocessable()->assertJsonValidationErrors('teen_id');
    }

    #[DataProvider('histories')]
    public function test_a_teen_cannot_read_the_history_of_another_teen(string $history): void
    {
        $alice = User::factory()->create(['role' => 'teen']);
        $bob = User::factory()->create(['role' => 'teen']);
        $this->createHistory($history, $alice, 1);
        $bobIds = $this->createHistory($history, $bob, 1);

        $response = $this->actingAs($bob)->getJson("/api/{$history}?teen_id={$alice->id}")->assertOk();

        $this->assertSame($bobIds, $response->json('data.*.id'));
    }

    #[DataProvider('histories')]
    public function test_guests_cannot_read_the_history(string $history): void
    {
        $this->getJson("/api/{$history}")->assertUnauthorized();
    }

    public function test_bootstrap_only_carries_pending_claims_but_counts_everything(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $teen = User::factory()->create(['role' => 'teen']);
        $otherTeen = User::factory()->create(['role' => 'teen']);
        $this->createHistory('claims', $teen, 3);
        $pendingId = $this->createHistory('claims', $teen, 1, 'pending')[0];
        $this->createHistory('claims', $otherTeen, 1, 'pending');
        $this->createHistory('redemptions', $teen, 3);
        $this->createHistory('redemptions', $otherTeen, 1);
        $this->createHistory('redemptions', $teen, 1, 'failed');

        $this->actingAs($teen)->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonCount(1, 'claims')
            ->assertJsonPath('claims.0.id', $pendingId)
            ->assertJsonPath('stats.pendingClaims', 1)
            ->assertJsonPath('stats.rewardsRedeemed', 3)
            ->assertJsonMissingPath('claimHistory')
            ->assertJsonMissingPath('redemptions');

        $this->actingAs($parent)->getJson('/api/bootstrap')
            ->assertOk()
            ->assertJsonCount(2, 'claims')
            ->assertJsonPath('stats.pendingClaims', 2)
            ->assertJsonPath('stats.rewardsRedeemed', 4);
    }

    public function test_available_chores_are_computed_separately_for_each_teen(): void
    {
        $this->travelTo('2027-01-20 12:00:00');
        $parent = User::factory()->create(['role' => 'parent']);
        $alice = User::factory()->create(['role' => 'teen']);
        $bob = User::factory()->create(['role' => 'teen']);
        $daily = Chore::factory()->create(['recurrence_type' => 'daily', 'created_by' => $parent->id]);
        $monthly = Chore::factory()->create(['recurrence_type' => 'monthly', 'created_by' => $parent->id]);
        $unlimited = Chore::factory()->create(['recurrence_type' => 'none', 'created_by' => $parent->id]);

        $this->claim($daily, $alice, '2027-01-20');
        $this->claim($monthly, $alice, '2027-01-01');
        $this->claim($unlimited, $alice, '2027-01-20');
        $this->claim($daily, $bob, '2027-01-19');
        $this->claim($monthly, $bob, '2026-12-01');

        $response = $this->actingAs($parent)->getJson('/api/bootstrap')->assertOk();

        $this->assertEqualsCanonicalizing([$unlimited->id], $response->json("availableChoresByTeen.{$alice->id}.*.id"));
        $this->assertEqualsCanonicalizing(
            [$daily->id, $monthly->id, $unlimited->id],
            $response->json("availableChoresByTeen.{$bob->id}.*.id"),
        );
    }

    public function test_bootstrap_query_count_does_not_grow_with_teens_and_chores(): void
    {
        $parent = User::factory()->create(['role' => 'parent']);
        $this->actingAs($parent);
        $addTeenAndChore = function () use ($parent): void {
            $teen = User::factory()->create(['role' => 'teen']);
            $chore = Chore::factory()->create(['recurrence_type' => 'daily', 'created_by' => $parent->id]);
            $this->claim($chore, $teen, now()->toDateString());
        };

        $addTeenAndChore();
        $initialCount = $this->countBootstrapQueries();
        $addTeenAndChore();
        $addTeenAndChore();

        $this->assertSame($initialCount, $this->countBootstrapQueries());
    }

    private function countBootstrapQueries(): int
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/bootstrap')->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    }

    /**
     * @return array<int, int> Ids of the created rows, oldest first
     */
    private function createHistory(string $history, User $teen, int $count, ?string $status = null): array
    {
        if ($history === 'claims') {
            $chore = Chore::factory()->create(['recurrence_type' => 'none']);

            return collect(range(1, $count))
                ->map(fn (): int => $this->claim($chore, $teen, now()->toDateString(), $status ?? 'approved')->id)
                ->all();
        }

        $reward = Reward::factory()->physical()->create();

        return collect(range(1, $count))
            ->map(fn (): int => RewardRedemption::query()->create([
                'user_id' => $teen->id,
                'reward_id' => $reward->id,
                'status' => $status ?? 'fulfilled',
                'redeemed_at' => now(),
            ])->id)
            ->all();
    }

    private function claim(Chore $chore, User $teen, string $periodStart, string $status = 'approved'): ChoreClaim
    {
        return ChoreClaim::query()->create([
            'chore_id' => $chore->id,
            'user_id' => $teen->id,
            'period_start' => $periodStart,
            'status' => $status,
        ]);
    }
}
