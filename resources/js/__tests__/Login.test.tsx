import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FormEvent, ReactNode } from 'react';
import { IntlProvider } from 'react-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Login from '../pages/Login';
import { INITIAL_AUTH_FORM } from '../spa/utils';

const { mockVerify, mockUsePasskeyVerify } = vi.hoisted(() => ({
    mockVerify: vi.fn(),
    mockUsePasskeyVerify: vi.fn(),
}));

vi.mock('@laravel/passkeys/react', () => ({
    usePasskeyVerify: (options: unknown) => {
        mockUsePasskeyVerify(options);

        return {
            verify: mockVerify,
            isLoading: false,
            error: null,
            isSupported: true,
        };
    },
}));

vi.mock('framer-motion', async () => {
    const React = await import('react');
    const motionProps = new Set([
        'initial',
        'animate',
        'exit',
        'transition',
        'variants',
        'whileHover',
        'whileTap',
        'whileInView',
        'layout',
    ]);

    const motion = new Proxy(
        {},
        {
            get: (_, tag: string) => {
                return ({ children, ...props }: { children?: ReactNode } & Record<string, unknown>) => {
                    const htmlProps = Object.fromEntries(
                        Object.entries(props).filter(([propName]) => !motionProps.has(propName)),
                    );

                    return React.createElement(tag, htmlProps, children);
                };
            },
        },
    );

    return { motion };
});

function renderLogin({
    busy = false,
    error = '',
    remember = INITIAL_AUTH_FORM.remember,
}: {
    busy?: boolean;
    error?: string;
    remember?: boolean;
} = {}) {
    const onChange = vi.fn();
    const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
    });

    render(
        <IntlProvider locale="en" messages={{}}>
            <Login
                authForm={{ ...INITIAL_AUTH_FORM, remember }}
                busy={busy}
                error={error}
                onChange={onChange}
                onSubmit={onSubmit}
            />
        </IntlProvider>,
    );

    return { onChange, onSubmit };
}

afterEach(() => {
    cleanup();
});

describe('Login', () => {
    it('starts passkey authentication when supported', () => {
        renderLogin();
        fireEvent.click(screen.getByRole('button', { name: 'Continue with Face ID or passkey' }));

        expect(mockVerify).toHaveBeenCalledTimes(1);
    });

    it('forwards field updates to the parent handler', () => {
        const { onChange } = renderLogin();

        fireEvent.change(screen.getByLabelText('Email'), {
            target: { value: 'teen@example.com' },
        });
        fireEvent.change(screen.getByLabelText('Password'), {
            target: { value: 'password' },
        });

        expect(onChange).toHaveBeenNthCalledWith(1, 'email', 'teen@example.com');
        expect(onChange).toHaveBeenNthCalledWith(2, 'password', 'password');
    });

    it('stays signed in by default and lets the user opt out', () => {
        const { onChange } = renderLogin();
        const checkbox = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Stay signed in' });

        expect(checkbox.checked).toBe(true);

        fireEvent.click(checkbox);

        expect(onChange).toHaveBeenCalledWith('remember', false);
    });

    it.each([true, false])('passes the stay signed in choice (%s) to passkey authentication', (remember) => {
        renderLogin({ remember });

        expect(mockUsePasskeyVerify).toHaveBeenLastCalledWith(expect.objectContaining({ remember }));
    });

    it('submits the form through the provided callback', () => {
        const { onSubmit } = renderLogin();
        const submitButton = screen.getByRole('button', { name: 'Sign in' });
        const form = submitButton.closest('form');

        if (!form) {
            throw new Error('Expected submit button to be inside a form element.');
        }

        fireEvent.submit(form);

        expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it('shows busy and error states', () => {
        renderLogin({
            busy: true,
            error: 'Invalid credentials.',
        });

        const submitButton = screen.getByRole('button', { name: /Signing in/ });

        expect(submitButton.hasAttribute('disabled')).toBe(true);
        expect(screen.getByText('Invalid credentials.')).toBeTruthy();
    });
});
