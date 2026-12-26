import { useEffect } from 'react';

export const SUCCESS_ALERT_DURATION_MS = 4000;

const variants = {
    success: 'bg-success-soft text-success',
    error: 'bg-danger-soft text-danger',
};

type AlertBannerProps = {
    message: string;
    variant: 'success' | 'error';
    onDismiss: () => void;
};

/** Message over the top of the screen, visible wherever the page is scrolled. */
export default function AlertBanner({ message, variant, onDismiss }: AlertBannerProps) {
    // Errors stay until tapped, so they can't vanish before being read.
    useEffect(() => {
        if (variant !== 'success') {
            return;
        }

        const timeout = window.setTimeout(onDismiss, SUCCESS_ALERT_DURATION_MS);

        return () => window.clearTimeout(timeout);
    }, [message, variant, onDismiss]);

    return (
        <div className="fixed top-3 left-1/2 z-150 w-[calc(100%-40px)] max-w-110 -translate-x-1/2" role={variant === 'error' ? 'alert' : 'status'}>
            <button type="button" className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border-none px-3.5 py-2.5 text-left font-sans text-sm font-bold shadow-lg ${variants[variant]}`} onClick={onDismiss}>
                <span>{message}</span>
                <span aria-hidden="true">✕</span>
            </button>
        </div>
    );
}
