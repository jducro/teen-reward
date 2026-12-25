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
        <div role={variant === 'error' ? 'alert' : 'status'}>
            <button type="button" className={`mx-5 mt-3 flex w-[calc(100%-40px)] cursor-pointer items-center justify-between gap-3 rounded-xl border-none px-3.5 py-2.5 text-left font-sans text-sm font-bold ${variants[variant]}`} onClick={onDismiss}>
                <span>{message}</span>
                <span aria-hidden="true">✕</span>
            </button>
        </div>
    );
}
