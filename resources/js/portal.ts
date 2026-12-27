import { Passkeys } from '@laravel/passkeys';

/** Offers the passkey sign-in of the captive portal when the browser supports it. */
export function setUpPortalPasskey(): void {
    const section = document.querySelector<HTMLElement>('[data-portal-passkey]');
    const button = section?.querySelector('button');
    const error = section?.querySelector<HTMLElement>('[role="alert"]');

    if (!section || !button || !error || !Passkeys.isSupported()) {
        return;
    }

    section.hidden = false;
    button.addEventListener('click', async () => {
        button.disabled = true;
        error.hidden = true;

        try {
            const { redirect } = await Passkeys.verify({
                routes: { submit: section.dataset.portalPasskey },
                remember: document.querySelector<HTMLInputElement>('#remember')?.checked,
            });
            window.location.assign(redirect ?? window.location.href);
        } catch {
            error.hidden = false;
            button.disabled = false;
        }
    });
}

setUpPortalPasskey();
