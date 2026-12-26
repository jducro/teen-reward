import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, expect, it, vi } from 'vitest';
import Shop from '../pages/Shop';
import type { Reward, Teen } from '../type';

// Node 22 has no Intl.DurationFormat.
vi.mock('../utils/date', () => ({ durationToHumanReadable: () => '1 h' }));

afterEach(cleanup);

const cinema: Reward = { id: 1, name: 'Cinema', pointsCost: 50, durationMinutes: 60, emoji: '🎬', type: 'physical', frequency: 'none', nextPeriodOn: null, limitReachedBy: [] };

const alice: Teen = { id: 7, name: 'Alice', email: 'alice@example.com', pointsBalance: 80, ban: null };
const bob: Teen = { ...alice, id: 8, name: 'Bob', pointsBalance: 20 };

function renderShop(props: Partial<Parameters<typeof Shop>[0]> = {}) {
    const handlers = {
        onRedeem: vi.fn().mockResolvedValue({ ok: true, voucherCode: 'ABC123' }),
        onRedeemForTeen: vi.fn().mockResolvedValue(true),
        onCreate: vi.fn().mockResolvedValue(true),
        onUpdate: vi.fn().mockResolvedValue(true),
        onDelete: vi.fn().mockResolvedValue(true),
    };
    render(
        <IntlProvider locale="en">
            <Shop rewards={[cinema]} teens={[alice, bob]} coins={80} canRedeem canManage={false} busyKey="" {...handlers} {...props} />
        </IntlProvider>,
    );

    return handlers;
}

it('lets a teen redeem a reward and shows the voucher', async () => {
    const { onRedeem } = renderShop();

    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
    expect(onRedeem).not.toHaveBeenCalled();
    expect(screen.getByText('You have 80 points. You will have 30 left.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Spend 50 points' }));
    expect(onRedeem).toHaveBeenCalledWith(1);
    expect((await screen.findByTestId('celebration')).textContent).toContain('ABC123');
});

it('keeps the voucher on screen until the backdrop is clicked', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
        renderShop();
        fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
        fireEvent.click(screen.getByRole('button', { name: 'Spend 50 points' }));
        const celebration = await screen.findByTestId('celebration');

        await act(() => vi.advanceTimersByTimeAsync(10000));
        fireEvent.click(screen.getByText('Code: ABC123'));
        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(screen.queryByText('Code: ABC123')).not.toBeNull();

        fireEvent.click(celebration);
        await waitFor(() => expect(screen.queryByText('Code: ABC123')).toBeNull());
    } finally {
        vi.useRealTimers();
    }
});

it('spends nothing when the teen cancels', () => {
    const { onRedeem } = renderShop();

    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onRedeem).not.toHaveBeenCalled();
});

it('tells a teen why the redemption failed', async () => {
    renderShop({ error: 'Server down', onRedeem: vi.fn().mockResolvedValue({ ok: false, voucherCode: '' }) });

    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
    fireEvent.click(screen.getByRole('button', { name: 'Spend 50 points' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Server down');
    expect(screen.queryByTestId('celebration')).toBeNull();
});

it('closes the success window from its button', async () => {
    renderShop();
    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
    fireEvent.click(screen.getByRole('button', { name: 'Spend 50 points' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByTestId('celebration')).toBeNull());
});

it('does not let a teen redeem what they cannot afford', () => {
    renderShop({ coins: 10 });

    expect((screen.getByRole('button', { name: 'Not enough' }) as HTMLButtonElement).disabled).toBe(true);
});

it('lets a parent create a Wi-Fi reward with a duration', async () => {
    const { onCreate } = renderShop({ canManage: true, canRedeem: false });

    fireEvent.click(screen.getByRole('button', { name: 'Add reward' }));
    fireEvent.click(screen.getByRole('button', { name: 'WiFi' }));
    fireEvent.change(screen.getByLabelText('Reward name'), { target: { value: 'Evening' } });
    fireEvent.change(screen.getByLabelText('Duration (minutes)'), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Evening', type: 'wifi', durationMinutes: 90 }));
    await waitFor(() => expect(screen.queryByLabelText('Reward name')).toBeNull());
});

it('lets a parent edit a reward, then delete it once confirmed', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { onUpdate, onDelete } = renderShop({ canManage: true, canRedeem: false });

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(onUpdate).toHaveBeenCalledWith(1, expect.objectContaining({ name: 'Cinema' }));

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledWith(1);
    confirm.mockRestore();
});

it("lets a parent spend a teen's points on a physical reward", async () => {
    const { onRedeemForTeen, onRedeem } = renderShop({ canManage: true, canRedeem: false });

    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
    const confirm = screen.getByRole('button', { name: 'Spend 50 points' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('With the points of'), { target: { value: '7' } });
    expect(screen.getByText('Alice will have 30 points left.')).toBeTruthy();
    fireEvent.click(confirm);

    expect(onRedeemForTeen).toHaveBeenCalledWith(1, 7);
    expect(onRedeem).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText('With the points of')).toBeNull());
});

it('does not let a parent spend points the teen does not have', () => {
    renderShop({ canManage: true, canRedeem: false });

    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
    fireEvent.change(screen.getByLabelText('With the points of'), { target: { value: '8' } });

    expect(screen.getByText('Bob is 30 points short.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Spend 50 points' }) as HTMLButtonElement).disabled).toBe(true);
});

it('keeps the dialog open with the error when the redemption fails', async () => {
    renderShop({ canManage: true, canRedeem: false, teens: [alice], error: 'Server down', onRedeemForTeen: vi.fn().mockResolvedValue(false) });

    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
    fireEvent.click(screen.getByRole('button', { name: 'Spend 50 points' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Server down');
});

it('does not let a parent redeem a Wi-Fi reward', () => {
    renderShop({ canManage: true, canRedeem: false, rewards: [{ ...cinema, type: 'wifi' }] });

    expect(screen.queryByRole('button', { name: 'Redeem' })).toBeNull();
});

const weeklyCinema: Reward = { ...cinema, frequency: 'weekly', nextPeriodOn: '2026-12-28', limitReachedBy: [7] };

it('tells a teen when a reward they already redeemed is back', () => {
    const { onRedeem } = renderShop({ rewards: [weeklyCinema] });

    expect(screen.getByText(/Once a week/)).toBeTruthy();
    expect(screen.getByText('Back on Monday, December 28')).toBeTruthy();
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Already redeemed' });
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(onRedeem).not.toHaveBeenCalled();
});

it('lets a teen redeem a limited reward while the limit is not reached', () => {
    renderShop({ rewards: [{ ...weeklyCinema, limitReachedBy: [] }] });

    expect(screen.queryByText(/Back on/)).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Redeem' }).disabled).toBe(false);
});

it('stops a parent only for the teen who reached the limit', () => {
    renderShop({ canManage: true, canRedeem: false, rewards: [weeklyCinema], teens: [alice, { ...bob, pointsBalance: 80 }] });
    fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
    const confirm = screen.getByRole<HTMLButtonElement>('button', { name: 'Spend 50 points' });

    fireEvent.change(screen.getByLabelText('With the points of'), { target: { value: '7' } });
    expect(screen.getByText('Alice has reached the limit. Back on Monday, December 28.')).toBeTruthy();
    expect(confirm.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('With the points of'), { target: { value: '8' } });
    expect(confirm.disabled).toBe(false);
});

it('adds a reward from a dialog, with its limit and an emoji from the keyboard', async () => {
    const { onCreate } = renderShop({ canManage: true, canRedeem: false });
    expect(screen.queryByLabelText('Reward name')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Add reward' }));
    fireEvent.change(screen.getByLabelText('Reward name'), { target: { value: ' Pizza ' } });
    fireEvent.change(screen.getByLabelText('Limit per teen'), { target: { value: 'twice_weekly' } });
    fireEvent.click(screen.getByRole('button', { name: /Open gallery/ }));
    fireEvent.change(screen.getByLabelText('Or an emoji from your keyboard'), { target: { value: 'pizza 👨‍👩‍👧 🍕' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use 👨‍👩‍👧' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Pizza', emoji: '👨‍👩‍👧', frequency: 'twice_weekly' }));
    await waitFor(() => expect(screen.queryByLabelText('Reward name')).toBeNull());
});

it('keeps the reward form open when the icon gallery is dismissed', () => {
    renderShop({ canManage: true, canRedeem: false });
    fireEvent.click(screen.getByRole('button', { name: 'Add reward' }));
    fireEvent.change(screen.getByLabelText('Reward name'), { target: { value: 'Pizza' } });
    fireEvent.click(screen.getByRole('button', { name: /Open gallery/ }));

    fireEvent(screen.getByRole('dialog', { name: 'Icon gallery' }), new Event('close'));

    expect(screen.queryByRole('dialog', { name: 'Icon gallery' })).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Reward name').value).toBe('Pizza');
});

it('refuses text that holds no emoji', () => {
    renderShop({ canManage: true, canRedeem: false });
    fireEvent.click(screen.getByRole('button', { name: 'Add reward' }));
    fireEvent.click(screen.getByRole('button', { name: /Open gallery/ }));
    fireEvent.change(screen.getByLabelText('Or an emoji from your keyboard'), { target: { value: 'pizza 12' } });

    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Use' }).disabled).toBe(true);
});

it('keeps the limit when editing and shows why saving failed', async () => {
    const onUpdate = vi.fn().mockResolvedValue(false);
    renderShop({ canManage: true, canRedeem: false, rewards: [weeklyCinema], onUpdate, error: 'Server down' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(onUpdate).toHaveBeenCalledWith(1, expect.objectContaining({ name: 'Cinema', frequency: 'weekly' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Server down');
});

it('has no limit for a Wi-Fi reward, which already has a duration', () => {
    const { onUpdate } = renderShop({ canManage: true, canRedeem: false, rewards: [weeklyCinema] });
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'WiFi' }));

    expect(screen.queryByLabelText('Limit per teen')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(onUpdate).toHaveBeenCalledWith(1, expect.objectContaining({ type: 'wifi', frequency: 'none' }));
});
