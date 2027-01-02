import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { IntlProvider } from 'react-intl';
import { afterEach, expect, it, vi } from 'vitest';
import Approvals from '../pages/Approvals';
import ParentDashboard from '../pages/ParentDashboard';
import type { Chore, Device, Teen } from '../type';

afterEach(cleanup);

const teens: Teen[] = [
    { id: 1, name: 'Alice', email: 'alice@example.com', pointsBalance: 120, ban: null },
    { id: 2, name: 'Bob', email: 'bob@example.com', pointsBalance: 30, ban: null },
];

function renderInEnglish(children: ReactNode) {
    return render(<IntlProvider locale="en">{children}</IntlProvider>);
}

function renderDashboard(props: Partial<Parameters<typeof ParentDashboard>[0]> = {}) {
    const onNavigate = vi.fn();
    renderInEnglish(
        <ParentDashboard userName="Sam" teens={teens} wifiSessions={[]} pendingActionCount={0} availableChores={4} rewardsRedeemed={7} onNavigate={onNavigate} {...props} />,
    );

    return onNavigate;
}

it('gives parents an overview of their teens instead of their own points and level', () => {
    renderDashboard();

    expect(screen.getByText('120 points')).toBeTruthy();
    expect(screen.getByText('30 points')).toBeTruthy();
    expect(screen.getByText(/Nothing to review/)).toBeTruthy();
    expect(screen.queryByText(/little ninja|Current points|level/i)).toBeNull();
});

it('leads from the dashboard to the items waiting for a decision', () => {
    const onNavigate = renderDashboard({ pendingActionCount: 2 });

    fireEvent.click(screen.getByRole('button', { name: /2 items to review/ }));

    expect(onNavigate).toHaveBeenCalledWith('approvals');
});

it('shows the Wi-Fi sessions in progress until they end', () => {
    vi.useFakeTimers({ now: new Date('2027-01-02T12:00:00Z') });
    try {
        renderDashboard({
            wifiSessions: [
                { teen: { id: 2, name: 'Bob' }, startedAt: '2027-01-02T11:00:00Z', endsAt: '2027-01-02T12:20:00Z' },
                { teen: { id: 1, name: 'Alice' }, startedAt: '2027-01-02T10:00:00Z', endsAt: '2027-01-02T14:00:00Z' },
                { teen: { id: 3, name: 'Zoe' }, startedAt: '2027-01-01T12:00:00Z', endsAt: '2027-01-04T15:00:00Z' },
            ],
        });

        expect(screen.getByText('20 min left')).toBeTruthy();
        expect(screen.getByText('2 h 0 min left')).toBeTruthy();
        expect(screen.getByText('2 d 3 h left')).toBeTruthy();
        expect(screen.getAllByText(/^Started: Jan 2/)).toHaveLength(2);
        expect(screen.getByRole('progressbar', { name: 'Wi-Fi time used by Alice' }).getAttribute('aria-valuenow')).toBe('50');

        act(() => vi.advanceTimersByTime(60 * 60_000));

        expect(screen.queryByRole('progressbar', { name: 'Wi-Fi time used by Bob' })).toBeNull();
        expect(screen.getByRole('progressbar', { name: 'Wi-Fi time used by Alice' }).getAttribute('aria-valuenow')).toBe('75');
    } finally {
        vi.useRealTimers();
    }
});

it('hides the Wi-Fi block when nobody has access', () => {
    renderDashboard();

    expect(screen.queryByRole('heading', { name: 'Wi-Fi in progress' })).toBeNull();
});

it('invites a parent without teens to add one', () => {
    const onNavigate = renderDashboard({ teens: [] });

    fireEvent.click(screen.getByRole('button', { name: 'Add teen' }));

    expect(onNavigate).toHaveBeenCalledWith('teens');
});

it('gathers claims, pending devices and claims on behalf of a teen', () => {
    const chore: Chore = { id: 9, title: 'Dishes', description: null, pointsValue: 5, category: 'quick', emoji: '🧹' };
    const device: Device = { id: 5, macAddress: 'aa:bb:cc:dd:ee:01', name: 'Phone', status: 'pending_approval', createdAt: null };
    const handlers = {
        onApproveClaim: vi.fn().mockResolvedValue(true),
        onRejectClaim: vi.fn().mockResolvedValue(true),
        onClaimForTeen: vi.fn().mockResolvedValue(true),
        onDeliverRedemption: vi.fn().mockResolvedValue(true),
        onCancelRedemption: vi.fn().mockResolvedValue(true),
        onApproveDevice: vi.fn().mockResolvedValue(true),
        onRejectDevice: vi.fn().mockResolvedValue(true),
    };
    renderInEnglish(
        <Approvals
            claims={[{ id: 3, status: 'pending', user: { id: 1, name: 'Alice' }, chore: { id: 8, title: 'Laundry', pointsValue: 10 } }]}
            redemptionsToDeliver={[]}
            devices={[device, { ...device, id: 6, name: 'Old tablet', status: 'active' }]}
            busyKey=""
            teens={teens}
            availableChoresByTeen={{ 1: [], 2: [chore] }}
            {...handlers}
        />,
    );

    expect(screen.getByRole('heading', { name: /To review/ }).closest('header')?.className).toContain('text-center');

    const [approveClaim, approveDevice] = screen.getAllByRole('button', { name: 'Approve' });
    fireEvent.click(approveClaim);
    fireEvent.click(approveDevice);
    fireEvent.change(screen.getByLabelText('Which teen?'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Give 5 points' }));

    // Buttons keep the same place whatever the length of the title.
    for (const button of [approveClaim, approveDevice, screen.getByRole('button', { name: 'Give 5 points' })]) {
        expect(button.closest('article')?.className).toContain('flex-col');
    }

    expect(handlers.onApproveClaim).toHaveBeenCalledWith(3);
    expect(handlers.onApproveDevice).toHaveBeenCalledWith(5);
    expect(handlers.onClaimForTeen).toHaveBeenCalledWith(9, 2);
    expect(screen.queryByText('Old tablet')).toBeNull();
});

it('asks for an optional reason before rejecting a claim', async () => {
    const onRejectClaim = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    renderInEnglish(
        <Approvals
            claims={[{ id: 3, status: 'pending', user: { id: 1, name: 'Alice' }, chore: { id: 8, title: 'Laundry', pointsValue: 10 } }]}
            redemptionsToDeliver={[]}
            devices={[]}
            busyKey=""
            error="Server down"
            teens={[]}
            onApproveClaim={vi.fn()}
            onRejectClaim={onRejectClaim}
            onClaimForTeen={vi.fn()}
            onDeliverRedemption={vi.fn()}
            onCancelRedemption={vi.fn()}
            onApproveDevice={vi.fn()}
            onRejectDevice={vi.fn()}
        />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onRejectClaim).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reason (optional)'), { target: { value: ' Still wet ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject the mission' }));

    expect(onRejectClaim).toHaveBeenCalledWith(3, 'Still wet');
    expect((await screen.findByRole('alert')).textContent).toBe('Server down');

    fireEvent.click(screen.getByRole('button', { name: 'Reject the mission' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('lists the rewards to hand over and confirms before giving points back', () => {
    const onDeliverRedemption = vi.fn().mockResolvedValue(true);
    const onCancelRedemption = vi.fn().mockResolvedValue(true);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    renderInEnglish(
        <Approvals
            claims={[]}
            redemptionsToDeliver={[{ id: 7, status: 'awaiting_delivery', pointsSpent: 60, voucherCode: null, redeemedAt: null, user: { id: 1, name: 'Alice' }, reward: { id: 2, name: 'Cinema' } }]}
            devices={[]}
            busyKey=""
            teens={[]}
            onApproveClaim={vi.fn()}
            onRejectClaim={vi.fn()}
            onClaimForTeen={vi.fn()}
            onDeliverRedemption={onDeliverRedemption}
            onCancelRedemption={onCancelRedemption}
            onApproveDevice={vi.fn()}
            onRejectDevice={vi.fn()}
        />,
    );

    expect(screen.getByText('Alice • 60 points')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Handed over' }));
    expect(onDeliverRedemption).toHaveBeenCalledWith(7);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirm).toHaveBeenCalledWith('Cancel “Cinema” and give 60 points back to Alice?');
    expect(onCancelRedemption).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancelRedemption).toHaveBeenCalledWith(7);
});

function renderReview(props: Partial<Parameters<typeof Approvals>[0]> = {}) {
    renderInEnglish(
        <Approvals
            claims={[]}
            redemptionsToDeliver={[]}
            devices={[]}
            busyKey=""
            teens={teens}
            availableChoresByTeen={{ 1: [], 2: [] }}
            onApproveClaim={vi.fn()}
            onRejectClaim={vi.fn()}
            onClaimForTeen={vi.fn()}
            onDeliverRedemption={vi.fn()}
            onCancelRedemption={vi.fn()}
            onApproveDevice={vi.fn()}
            onRejectDevice={vi.fn()}
            {...props}
        />,
    );
}

it('hides the empty blocks and says when there is nothing to review', () => {
    renderReview();

    // Only the screen title is left.
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(1);
    expect(screen.getByText(/Nothing to review/)).toBeTruthy();
});

it('keeps the teen picker while another teen has a mission to record', () => {
    renderReview({ availableChoresByTeen: { 1: [], 2: [{ id: 9, title: 'Dishes', description: null, pointsValue: 5, category: 'quick', emoji: '🧹' }] } });

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    expect(screen.getByLabelText('Which teen?')).toBeTruthy();
    expect(screen.queryByText(/Nothing to review/)).toBeNull();
});

it('leads from each parent summary card to its screen', () => {
    const onNavigate = renderDashboard();

    fireEvent.click(screen.getByRole('button', { name: /Missions/ }));
    fireEvent.click(screen.getByRole('button', { name: /Teens/ }));
    fireEvent.click(screen.getByRole('button', { name: /Rewards redeemed/ }));

    expect(onNavigate.mock.calls).toEqual([['tasks'], ['teens'], ['activity']]);
});

it('flags the teens who are banned now or later', () => {
    const ban = { id: 1, startsAt: '', endsAt: '', startsAtIso: '', endsAtIso: '', timeZone: 'UTC', revokeStatus: null };
    renderDashboard({
        teens: [
            { ...teens[0], ban: { ...ban, active: true } },
            { ...teens[1], ban: { ...ban, active: false } },
        ],
    });

    expect(screen.getByText(/Ban in effect/)).toBeTruthy();
    expect(screen.getByText(/Ban scheduled/)).toBeTruthy();
});
