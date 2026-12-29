import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { afterEach, expect, it, vi } from 'vitest';
import Teens from '../pages/Teens';
import type { Teen } from '../type';

afterEach(cleanup);

const alice: Teen = { id: 1, name: 'Alice', email: 'alice@example.com', pointsBalance: 120, ban: null };
const ban: NonNullable<Teen['ban']> = {
    id: 7,
    startsAt: '2030-01-01T10:00',
    endsAt: '2030-01-02T10:00',
    startsAtIso: '2030-01-01T10:00:00+01:00',
    endsAtIso: '2030-01-02T10:00:00+01:00',
    timeZone: 'Europe/Paris',
    active: true,
    revokeStatus: null,
};

function renderTeens(teen: Teen = alice, props: Partial<Parameters<typeof Teens>[0]> = {}) {
    const handlers = {
        onSaveBan: vi.fn().mockResolvedValue(true),
        onCancelBan: vi.fn().mockResolvedValue(true),
        onRetryBanWifi: vi.fn().mockResolvedValue(true),
    };
    render(
        <IntlProvider locale="en">
            <Teens teens={[teen]} busyKey="" canManage onCreateTeen={vi.fn()} onUpdateTeen={vi.fn()} {...handlers} {...props} />
        </IntlProvider>,
    );

    return handlers;
}

it('lists teens in a table without their email or an open form', () => {
    renderTeens();

    expect(screen.getByRole('row', { name: /Alice 120/ })).toBeTruthy();
    expect(screen.queryByText('alice@example.com')).toBeNull();
    expect(screen.queryByLabelText('Name')).toBeNull();
});

it('adds a teen from a dialog', async () => {
    const onCreateTeen = vi.fn().mockResolvedValue(true);
    renderTeens(alice, { onCreateTeen });
    fireEvent.click(screen.getByRole('button', { name: 'Add teen' }));
    const dialog = within(screen.getByRole('dialog'));

    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: ' Bob ' } });
    fireEvent.change(dialog.getByLabelText('Email (optional)'), { target: { value: 'bob@example.com' } });
    fireEvent.change(dialog.getByLabelText('Password'), { target: { value: 'secret-password' } });
    fireEvent.change(dialog.getByLabelText('Confirm password'), { target: { value: 'secret-password' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add teen' }));

    expect(onCreateTeen).toHaveBeenCalledWith(expect.objectContaining({ name: 'Bob', email: 'bob@example.com' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('adds a teen who does not sign in without asking for a password', () => {
    const onCreateTeen = vi.fn().mockResolvedValue(true);
    renderTeens(alice, { onCreateTeen });
    fireEvent.click(screen.getByRole('button', { name: 'Add teen' }));
    const dialog = within(screen.getByRole('dialog'));

    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'Leo' } });
    expect(dialog.queryByLabelText('Password')).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Add teen' }));

    expect(onCreateTeen).toHaveBeenCalledWith(expect.objectContaining({ name: 'Leo', email: '', password: '', passwordConfirmation: '' }));
});

it('requires a password when a managed teen gets an email', () => {
    renderTeens({ ...alice, email: null });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Alice' }));
    fireEvent.change(screen.getByLabelText('Email (optional)'), { target: { value: 'alice@example.com' } });

    expect(screen.getByLabelText<HTMLInputElement>('Password').required).toBe(true);
});

it('warns that removing the email removes the sign-in and drops a typed password', () => {
    const onUpdateTeen = vi.fn().mockResolvedValue(true);
    renderTeens(alice, { onUpdateTeen });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Alice' }));
    fireEvent.change(screen.getByLabelText('New password (optional)'), { target: { value: 'secret-password' } });
    fireEvent.change(screen.getByLabelText('Email (optional)'), { target: { value: '' } });

    expect(screen.getByText('Without an email, Alice will no longer be able to sign in.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Update teen' }));

    expect(onUpdateTeen).toHaveBeenCalledWith(1, expect.objectContaining({ email: '', password: '' }));
});

it('edits a teen and shows why saving failed', async () => {
    const onUpdateTeen = vi.fn().mockResolvedValue(false);
    renderTeens(alice, { onUpdateTeen, error: 'This email is taken.' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Alice' }));
    expect(screen.getByLabelText<HTMLInputElement>('Email (optional)').value).toBe('alice@example.com');

    fireEvent.click(screen.getByRole('button', { name: 'Update teen' }));

    expect((await screen.findByRole('alert')).textContent).toBe('This email is taken.');
    expect(onUpdateTeen).toHaveBeenCalledWith(1, expect.objectContaining({ name: 'Alice' }));
});

it('asks for confirmation before deleting a teen', async () => {
    const onDeleteTeen = vi.fn().mockResolvedValue(undefined);
    renderTeens(alice, { onDeleteTeen });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Alice' }));

    expect(onDeleteTeen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));

    expect(onDeleteTeen).toHaveBeenCalledWith(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('schedules a ban with a duration shortcut and closes the dialog', async () => {
    const { onSaveBan } = renderTeens();
    fireEvent.click(screen.getByRole('button', { name: 'Ban Alice' }));
    expect(screen.getByRole<HTMLButtonElement>('button', { name: '1 week' }).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Ban starts'), { target: { value: '2030-03-30T18:00' } });
    fireEvent.click(screen.getByRole('button', { name: '1 week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Schedule ban' }));

    expect(onSaveBan).toHaveBeenCalledWith(1, '2030-03-30T18:00', '2030-04-06T18:00');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('keeps the dialog open and shows why saving failed', async () => {
    renderTeens(alice, { onSaveBan: vi.fn().mockResolvedValue(null), error: 'The ban must start in the future.' });
    fireEvent.click(screen.getByRole('button', { name: 'Ban Alice' }));
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.change(screen.getByLabelText('Ban starts'), { target: { value: '2020-01-01T10:00' } });
    fireEvent.change(screen.getByLabelText('Ban ends'), { target: { value: '2020-01-02T10:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Schedule ban' }));

    expect((await screen.findByRole('alert')).textContent).toBe('The ban must start in the future.');
    expect(screen.getByRole('dialog')).toBeTruthy();
});

it('lets the parent retry when UniFi could not shorten the Wi-Fi access', () => {
    const { onRetryBanWifi } = renderTeens({ ...alice, ban: { ...ban, active: false, revokeStatus: 'failed' } });
    expect(screen.getByRole('status').textContent).toBe('Wi-Fi access could not be shortened.');

    const retryButton = screen.getByRole('button', { name: 'Retry the Wi-Fi change for Alice' });
    expect(retryButton.className).toContain('min-h-11');
    fireEvent.click(retryButton);

    expect(onRetryBanWifi).toHaveBeenCalledWith(1, 7);
});

it('does not offer a Wi-Fi retry when nothing failed', () => {
    renderTeens({ ...alice, ban });

    expect(screen.queryByRole('button', { name: /Retry/ })).toBeNull();
});

it('lifts an ongoing ban from its line in the row', async () => {
    const { onCancelBan } = renderTeens({ ...alice, ban });

    fireEvent.click(screen.getByRole('button', { name: /Banned until/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel ban' }));

    expect(onCancelBan).toHaveBeenCalledWith(1, 7);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('announces a scheduled ban and a failed Wi-Fi revocation in the row', () => {
    renderTeens({ ...alice, ban: { ...ban, active: false, revokeStatus: 'failed' } });

    expect(screen.getByRole('button', { name: /Ban from/ })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Wi-Fi access could not be shortened.');
});

it('sums up the accounts and their points above the table', () => {
    renderTeens();

    expect(screen.getByRole('heading', { name: /Manage teens/ })).toBeTruthy();
    expect(screen.getByText('1 teen account(s) • 120 total points')).toBeTruthy();
});

it('invites to add a teen when there is none', () => {
    renderTeens(alice, { teens: [] });

    expect(screen.getByText('No teen accounts found.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add teen' })).toBeTruthy();
});

it('shows nothing but a notice to someone who cannot manage teens', () => {
    renderTeens(alice, { canManage: false });

    expect(screen.getByText('Parent access only.')).toBeTruthy();
    expect(screen.queryByText('Alice')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
});

it('keeps the icon of a row action centred in its button', () => {
    renderTeens();

    const wrapper = screen.getByRole('button', { name: 'Edit Alice' }).firstElementChild;

    // A flex wrapper leaves no room for text descenders below the icon.
    expect(wrapper?.classList.contains('flex')).toBe(true);
});

it('says that Wi-Fi access could not be revoked during the ban', () => {
    renderTeens({ ...alice, ban: { ...ban, revokeStatus: 'failed' } });

    expect(screen.getByRole('status').textContent).toBe('Wi-Fi access could not be revoked.');
});
