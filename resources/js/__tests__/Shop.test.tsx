import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, expect, it, vi } from 'vitest';
import Shop from '../pages/Shop';
import type { Reward, Teen } from '../type';

// Node 22 has no Intl.DurationFormat.
vi.mock('../utils/date', () => ({ durationToHumanReadable: () => '1 h' }));

afterEach(cleanup);

const cinema: Reward = { id: 1, name: 'Cinema', pointsCost: 50, durationMinutes: 60, emoji: '🎬', type: 'physical' };

const alice: Teen = { id: 7, name: 'Alice', email: 'alice@example.com', pointsBalance: 5, ban: null };
const bob: Teen = { ...alice, id: 8, name: 'Bob' };

function renderShop(props: Partial<Parameters<typeof Shop>[0]> = {}) {
    const handlers = {
        onRedeem: vi.fn().mockResolvedValue({ ok: true, voucherCode: 'ABC123' }),
        onGive: vi.fn().mockResolvedValue(true),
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

    expect(onRedeem).toHaveBeenCalledWith(1);
    expect((await screen.findByTestId('celebration')).textContent).toContain('ABC123');
});

it('keeps the voucher on screen until the backdrop is clicked', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
        renderShop();
        fireEvent.click(screen.getByRole('button', { name: 'Redeem' }));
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

it('does not let a teen redeem what they cannot afford', () => {
    renderShop({ coins: 10 });

    expect((screen.getByRole('button', { name: 'Not enough' }) as HTMLButtonElement).disabled).toBe(true);
});

it('lets a parent create a Wi-Fi reward with a duration', async () => {
    const { onCreate } = renderShop({ canManage: true, canRedeem: false });

    fireEvent.click(screen.getByRole('button', { name: 'WiFi' }));
    fireEvent.change(screen.getByLabelText('Reward name'), { target: { value: 'Evening' } });
    fireEvent.change(screen.getByLabelText('Duration (minutes)'), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add reward' }));

    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Evening', type: 'wifi', durationMinutes: 90 }));
    await waitFor(() => expect((screen.getByLabelText('Reward name') as HTMLInputElement).value).toBe(''));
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

it('lets a parent give a physical reward to the teen they choose', async () => {
    const { onGive } = renderShop({ canManage: true, canRedeem: false });

    fireEvent.click(screen.getByRole('button', { name: 'Give' }));
    expect((screen.getByRole('button', { name: 'Give the reward' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Give to'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Give the reward' }));

    expect(onGive).toHaveBeenCalledWith(1, 8);
    await waitFor(() => expect(screen.queryByLabelText('Give to')).toBeNull());
});

it('keeps the gift dialog open with the error when giving fails', async () => {
    renderShop({ canManage: true, canRedeem: false, teens: [alice], error: 'Server down', onGive: vi.fn().mockResolvedValue(false) });

    fireEvent.click(screen.getByRole('button', { name: 'Give' }));
    fireEvent.click(screen.getByRole('button', { name: 'Give the reward' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Server down');
});

it('only offers to give physical rewards, and only to parents', () => {
    renderShop({ canManage: true, canRedeem: false, rewards: [{ ...cinema, type: 'wifi' }] });
    expect(screen.queryByRole('button', { name: 'Give' })).toBeNull();
    cleanup();

    renderShop();
    expect(screen.queryByRole('button', { name: 'Give' })).toBeNull();
});
