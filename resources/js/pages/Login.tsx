import { motion } from 'framer-motion';
import { useIntl } from 'react-intl';
import { usePasskeyVerify } from '@laravel/passkeys/react';
import HomeHeading from '../components/HomeHeading';
import type { LoginProps } from '../type';

export default function Login({ authForm, busy, error, onChange, onSubmit }: LoginProps) {
    const intl = useIntl();
    const passkey = usePasskeyVerify({
        remember: authForm.remember,
        onSuccess: (response) => {
            if (response.redirect) {
                window.location.assign(response.redirect);
            }
        },
    });

    return (
        <div className="flex flex-col gap-[15px] p-5 pb-20 min-[900px]:px-7.5 min-[900px]:pt-7 min-[900px]:pb-24 max-[480px]:p-3 max-[480px]:pb-6">
            <div className="mx-auto w-full grow pt-2 text-center min-[900px]:max-w-160">
                <HomeHeading
                    greeting={intl.formatMessage({ id: 'dashboard.greeting', defaultMessage: 'Hey little ninja 👋' })}
                    name={intl.formatMessage({ id: 'auth.tab.login', defaultMessage: 'Sign in' })}
                />

                <motion.div
                    className="relative overflow-hidden rounded-3xl bg-linear-135 from-sun to-brand-warm shadow-panel my-5 p-5 max-[480px]:my-3.5 max-[480px]:p-4"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                >
                    <span className="absolute -top-2.5 -right-2.5 text-[80px] opacity-20" aria-hidden="true">💰</span>
                    <p className="mb-2 text-sm tracking-[2px] text-white uppercase">{intl.formatMessage({ id: 'login.appLabel', defaultMessage: 'teen-reward account' })}</p>
                    <div className="text-[44px] leading-tight font-black max-[480px]:text-[38px]">🔐</div>
                    <form className="mt-2.5 flex flex-col gap-2" onSubmit={onSubmit}>
                        <div>
                            <label htmlFor="login-email" className="mb-1.5 block text-xs font-bold tracking-wide text-white uppercase">{intl.formatMessage({ id: 'auth.label.email', defaultMessage: 'Email' })}</label>
                            <input
                                id="login-email"
                                type="email"
                                value={authForm.email}
                                onChange={(event) => onChange('email', event.target.value)}
                                className="w-full rounded-xl border-none bg-white px-3.5 py-3 font-sans text-[15px] text-ink focus:outline-3 focus:outline-sun/55 focus:outline-solid"
                                autoComplete="username webauthn"
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="login-password" className="mb-1.5 block text-xs font-bold tracking-wide text-white uppercase">{intl.formatMessage({ id: 'auth.label.password', defaultMessage: 'Password' })}</label>
                            <input
                                id="login-password"
                                type="password"
                                value={authForm.password}
                                onChange={(event) => onChange('password', event.target.value)}
                                className="w-full rounded-xl border-none bg-white px-3.5 py-3 font-sans text-[15px] text-ink focus:outline-3 focus:outline-sun/55 focus:outline-solid"
                                autoComplete="current-password"
                                required
                            />
                        </div>
                        <label className="flex cursor-pointer items-center justify-center gap-2 py-1 text-sm font-bold text-white">
                            <input
                                type="checkbox"
                                checked={authForm.remember}
                                onChange={(event) => onChange('remember', event.target.checked)}
                                className="m-0 size-5 shrink-0 cursor-pointer accent-brand-strong"
                            />
                            {intl.formatMessage({ id: 'auth.label.remember', defaultMessage: 'Stay signed in' })}
                        </label>
                        <button type="submit" className="mt-2 border-none bg-linear-135 from-brand to-brand-warm text-white shadow-panel w-full cursor-pointer rounded-[14px] px-4 py-3 font-sans text-base leading-tight font-bold disabled:cursor-not-allowed disabled:opacity-75" disabled={busy}>
                            {busy
                                ? intl.formatMessage({ id: 'login.signingIn', defaultMessage: 'Signing in…' })
                                : intl.formatMessage({ id: 'auth.action.login', defaultMessage: 'Sign in' })}
                        </button>
                    </form>
                    {passkey.isSupported && (
                        <button
                            type="button"
                            className="mt-2.5 min-h-12 border-2 border-solid border-brand-warm bg-white text-ink max-[480px]:px-3 max-[480px]:text-[15px] w-full cursor-pointer rounded-[14px] px-4 py-3 font-sans text-base leading-tight font-bold disabled:cursor-not-allowed disabled:opacity-75"
                            onClick={() => void passkey.verify()}
                            disabled={passkey.isLoading || busy}
                        >
                            {passkey.isLoading
                                ? intl.formatMessage({ id: 'login.passkeyLoading', defaultMessage: 'Waiting for passkey…' })
                                : intl.formatMessage({ id: 'auth.action.passkey', defaultMessage: 'Continue with Face ID or passkey' })}
                        </button>
                    )}
                    {passkey.error && <p className="mt-3.5 text-sm font-bold text-danger">{intl.formatMessage({ id: 'login.passkeyError', defaultMessage: 'Passkey sign in failed. You can still use your password.' })}</p>}
                </motion.div>

                {error ? <p className="mt-3.5 text-sm font-bold text-danger">{error}</p> : null}

                {import.meta.env.DEV ? (
                    <motion.div
                        className="mt-5 animate-pulse-soft rounded-2xl bg-brand px-5 py-4 text-[15px] font-bold text-white"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.3 }}
                    >
                        {intl.formatMessage({ id: 'login.demoHint', defaultMessage: '🧪 Local test: teen@example.com / password' })}
                    </motion.div>
                ) : null}
            </div>
        </div>
    );
}
