import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AlertBanner, { SUCCESS_ALERT_DURATION_MS } from '../components/AlertBanner';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('AlertBanner', () => {
    it.each(['success', 'error'] as const)('dismisses a %s banner on click', (variant) => {
        const onDismiss = vi.fn();
        render(<AlertBanner message="Hello" variant={variant} onDismiss={onDismiss} />);

        fireEvent.click(screen.getByRole('button'));

        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('dismisses a success banner after a delay', () => {
        const onDismiss = vi.fn();
        render(<AlertBanner message="Hello" variant="success" onDismiss={onDismiss} />);

        act(() => vi.advanceTimersByTime(SUCCESS_ALERT_DURATION_MS - 1));
        expect(onDismiss).not.toHaveBeenCalled();

        act(() => vi.advanceTimersByTime(1));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('keeps an error banner until it is clicked', () => {
        const onDismiss = vi.fn();
        render(<AlertBanner message="Oops" variant="error" onDismiss={onDismiss} />);

        act(() => vi.advanceTimersByTime(SUCCESS_ALERT_DURATION_MS * 10));

        expect(onDismiss).not.toHaveBeenCalled();
    });
});
