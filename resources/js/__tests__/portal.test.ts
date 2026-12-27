import { Passkeys } from '@laravel/passkeys';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setUpPortalPasskey } from '../portal';

vi.mock('@laravel/passkeys', () => ({ Passkeys: { isSupported: vi.fn(() => false), verify: vi.fn() } }));

const assign = vi.fn();

beforeEach(() => {
    document.body.innerHTML = `
        <input id="remember" type="checkbox" checked>
        <div data-portal-passkey="/passkeys/login?portal=1" hidden>
            <button type="button">Passkey</button>
            <p role="alert" hidden>Failed</p>
        </div>`;
    vi.stubGlobal('location', { href: 'https://portal.test/guest/s/default', assign });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

function elements() {
    return {
        section: document.querySelector<HTMLElement>('[data-portal-passkey]')!,
        button: document.querySelector('button')!,
        error: document.querySelector<HTMLElement>('[role="alert"]')!,
    };
}

it('keeps the passkey button hidden when the browser does not support it', () => {
    vi.mocked(Passkeys.isSupported).mockReturnValue(false);
    setUpPortalPasskey();

    expect(elements().section.hidden).toBe(true);
});

it('signs in for the portal and follows the redirect', async () => {
    vi.mocked(Passkeys.isSupported).mockReturnValue(true);
    vi.mocked(Passkeys.verify).mockResolvedValue({ redirect: 'https://portal.test/portal' });
    setUpPortalPasskey();

    expect(elements().section.hidden).toBe(false);
    elements().button.click();

    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://portal.test/portal'));
    expect(Passkeys.verify).toHaveBeenCalledWith({ routes: { submit: '/passkeys/login?portal=1' }, remember: true });
});

it('does not remember a teen who opted out', async () => {
    vi.mocked(Passkeys.isSupported).mockReturnValue(true);
    vi.mocked(Passkeys.verify).mockResolvedValue({});
    document.querySelector<HTMLInputElement>('#remember')!.checked = false;
    setUpPortalPasskey();
    elements().button.click();

    await vi.waitFor(() => expect(Passkeys.verify).toHaveBeenCalledWith(expect.objectContaining({ remember: false })));
});

it('says when the passkey failed and lets the teen try again', async () => {
    vi.mocked(Passkeys.isSupported).mockReturnValue(true);
    vi.mocked(Passkeys.verify).mockRejectedValue(new Error('cancelled'));
    setUpPortalPasskey();
    elements().button.click();

    expect(elements().button.disabled).toBe(true);
    await vi.waitFor(() => expect(elements().error.hidden).toBe(false));
    expect(elements().button.disabled).toBe(false);
    expect(assign).not.toHaveBeenCalled();
});

it('does nothing on the portal screens without a sign-in form', () => {
    document.body.innerHTML = '';

    expect(() => setUpPortalPasskey()).not.toThrow();
});
