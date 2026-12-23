import { useEffect } from 'react';

export const SUCCESS_ALERT_DURATION_MS = 4000;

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
            <button type="button" className={`app-alert ${variant}`} onClick={onDismiss}>
                <span>{message}</span>
                <span aria-hidden="true">✕</span>
            </button>
        </div>
    );
}
