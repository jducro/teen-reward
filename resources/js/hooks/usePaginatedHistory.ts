import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../spa/api';
import { resolveErrorMessage } from '../spa/utils';
import type { HistoryPage } from '../type';

const request = apiRequest as (url: string) => Promise<unknown>;

/** Loads a history page by page, starting over whenever the selected teen changes. */
export function usePaginatedHistory<T>(url: string, teenId: number | null) {
    const [items, setItems] = useState<T[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    // Responses to an outdated request (other teen, unmounted page) must be ignored.
    const latestRequest = useRef(0);

    const load = useCallback(async (cursor: string | null) => {
        const requestId = ++latestRequest.current;
        const params = new URLSearchParams();

        if (teenId !== null) {
            params.set('teen_id', String(teenId));
        }

        if (cursor) {
            params.set('cursor', cursor);
        }

        setLoading(true);
        setError('');

        try {
            const query = params.toString();
            const page = (await request(query ? `${url}?${query}` : url)) as HistoryPage<T>;

            if (requestId === latestRequest.current) {
                setItems((current) => (cursor ? [...current, ...page.data] : page.data));
                setNextCursor(page.nextCursor);
            }
        } catch (requestError) {
            if (requestId === latestRequest.current) {
                setError(resolveErrorMessage(requestError));
            }
        } finally {
            if (requestId === latestRequest.current) {
                setLoading(false);
            }
        }
    }, [teenId, url]);

    useEffect(() => {
        setItems([]);
        setNextCursor(null);
        void load(null);

        return () => {
            latestRequest.current++;
        };
    }, [load]);

    return {
        items,
        loading,
        error,
        hasMore: nextCursor !== null,
        // Also retries the page that failed: the cursor only moves forward on success.
        loadMore: () => load(nextCursor),
    };
}
