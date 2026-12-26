import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, FormEvent } from 'react';
import { IntlProvider } from 'react-intl';
import { afterEach, expect, it, vi } from 'vitest';
import Settings from '../pages/Settings';

vi.mock('@laravel/passkeys', () => ({ Passkeys: { isSupported: () => true } }));

afterEach(cleanup);

function renderSettings(overrides: Partial<ComponentProps<typeof Settings>> = {}) {
    const submit = () => vi.fn((event: FormEvent<HTMLFormElement>) => event.preventDefault());
    const props = {
        busyKey: '',
        passkeys: [],
        isParent: false,
        profileForm: { name: 'Alice', email: 'alice@example.com' },
        passwordForm: { currentPassword: 'old-secret', password: 'new-secret', passwordConfirmation: 'new-secret' },
        deletePassword: 'old-secret',
        passkeyName: '',
        passkeyPassword: '',
        onLogout: vi.fn(),
        onUpdateProfile: submit(),
        onUpdatePassword: submit(),
        onDeleteAccount: submit(),
        onTestUniFiConnection: vi.fn(),
        onRegisterPasskey: vi.fn(),
        onDeletePasskey: vi.fn(),
        onChangePasskeyName: vi.fn(),
        onChangePasskeyPassword: vi.fn(),
        onChangeProfile: vi.fn(),
        onChangePassword: vi.fn(),
        onChangeDeletePassword: vi.fn(),
        ...overrides,
    } as unknown as ComponentProps<typeof Settings>;

    render(
        <IntlProvider locale="en">
            <Settings {...props} />
        </IntlProvider>,
    );

    return props;
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('submits each account form on its own', () => {
    const props = renderSettings();

    click('Save profile');
    expect(props.onUpdateProfile).toHaveBeenCalledOnce();
    expect(props.onUpdatePassword).not.toHaveBeenCalled();

    click('Update password');
    expect(props.onUpdatePassword).toHaveBeenCalledOnce();

    click('Delete account');
    expect(props.onDeleteAccount).toHaveBeenCalledOnce();
});

it('logs out', () => {
    const props = renderSettings();

    click('Log out');

    expect(props.onLogout).toHaveBeenCalledOnce();
});

it('reports typed values to the right field', () => {
    const props = renderSettings();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Alicia' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'another' } });

    expect(props.onChangeProfile).toHaveBeenCalledWith('name', 'Alicia');
    expect(props.onChangePassword).toHaveBeenCalledWith('password', 'another');
});

it('adds a passkey only once it has a name and the password', () => {
    renderSettings();

    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add passkey' }).disabled).toBe(true);
});

it('registers and removes passkeys', () => {
    const props = renderSettings({
        passkeyName: 'Phone',
        passkeyPassword: 'old-secret',
        passkeys: [{ id: 3, name: 'Laptop' }] as ComponentProps<typeof Settings>['passkeys'],
    });

    click('Add passkey');
    click('Remove');

    expect(props.onRegisterPasskey).toHaveBeenCalledOnce();
    expect(props.onDeletePasskey).toHaveBeenCalledWith(3);
});

it('offers the UniFi test to parents only', () => {
    renderSettings();
    expect(screen.queryByRole('button', { name: 'Test UniFi connection' })).toBeNull();
    cleanup();

    const props = renderSettings({ isParent: true });
    click('Test UniFi connection');

    expect(props.onTestUniFiConnection).toHaveBeenCalledOnce();
});

it.each([
    ['logout', 'Log out'],
    ['profile:update', 'Save profile'],
    ['profile:password', 'Update password'],
    ['passkey:register', 'Add passkey'],
    ['passkey:delete:3', 'Remove'],
    ['profile:delete', 'Delete account'],
    ['unifi:test-connection', 'Test UniFi connection'],
])('disables only the button of the running action (%s)', (busyKey, name) => {
    renderSettings({
        busyKey,
        isParent: true,
        passkeyName: 'Phone',
        passkeyPassword: 'old-secret',
        passkeys: [{ id: 3, name: 'Laptop' }] as ComponentProps<typeof Settings>['passkeys'],
    });

    const disabled = screen.getAllByRole<HTMLButtonElement>('button').filter((button) => button.disabled);

    expect(disabled.map((button) => button.textContent)).toEqual([name]);
});
