<?php

namespace Tests\Feature;

use App\Models\Chore;
use App\Models\ChoreClaim;
use App\Models\User;
use App\Services\ClaimService;
use Carbon\Carbon;
use Illuminate\Support\Carbon as SupportCarbon;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CustomRecurrenceTest extends TestCase
{
    public function test_a_monthly_chore_created_on_the_31st_can_be_claimed_once_every_calendar_month(): void
    {
        $chore = $this->monthlyChore('2027-01-31 10:00:00', 1);
        $teen = User::factory()->create(['role' => 'teen']);

        $attempts = [
            '2027-01-31 12:00:00' => 201,
            '2027-02-01 08:00:00' => 201,
            '2027-02-28 20:00:00' => 422,
            '2027-03-01 08:00:00' => 201,
            '2027-03-31 20:00:00' => 422,
            '2027-04-01 08:00:00' => 201,
        ];

        foreach ($attempts as $date => $expectedStatus) {
            $this->travelTo(SupportCarbon::parse($date));

            $status = $this->actingAs($teen)->postJson("/api/chores/{$chore->id}/claim")->status();

            $this->assertSame($expectedStatus, $status, "Unexpected response on {$date}.");
        }

        $this->assertSame(
            ['2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01'],
            ChoreClaim::query()->orderBy('id')->get()
                ->map(fn (ChoreClaim $claim): string => Carbon::parse($claim->period_start)->toDateString())
                ->all(),
        );
    }

    #[DataProvider('monthlyPeriods')]
    public function test_custom_monthly_periods_follow_calendar_months(
        string $createdAt,
        int $interval,
        string $now,
        string $expectedPeriodStart,
    ): void {
        $periodStart = app(ClaimService::class)
            ->calculatePeriodStart($this->monthlyChore($createdAt, $interval), Carbon::parse($now));

        $this->assertSame($expectedPeriodStart, $periodStart->toDateString());
    }

    /**
     * @return array<string, array{string, int, string, string}>
     */
    public static function monthlyPeriods(): array
    {
        return [
            'mid-month creation, start of next month' => ['2027-01-15', 1, '2027-02-01 00:00:00', '2027-02-01'],
            'leap year' => ['2028-01-31', 1, '2028-02-29 12:00:00', '2028-02-01'],
            'across a year' => ['2027-12-31', 1, '2028-01-01 00:00:00', '2028-01-01'],
            'every two months, still in first period' => ['2026-12-31', 2, '2027-01-31 23:59:59', '2026-12-01'],
            'every two months, second period' => ['2026-12-31', 2, '2027-02-01 00:00:00', '2027-02-01'],
            'every two months, end of second period' => ['2026-12-31', 2, '2027-03-31 23:59:59', '2027-02-01'],
        ];
    }

    private function monthlyChore(string $createdAt, int $interval): Chore
    {
        return Chore::factory()->create([
            'recurrence_type' => 'custom',
            'recurrence_interval' => $interval,
            'recurrence_unit' => 'months',
            'created_at' => $createdAt,
        ]);
    }
}
