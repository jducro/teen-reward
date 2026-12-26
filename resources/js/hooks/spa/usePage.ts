import { useCallback, useEffect, useState } from 'react';
import type { AppPage } from '../../type';

const PAGES: AppPage[] = ['home', 'approvals', 'tasks', 'shop', 'teens', 'devices', 'settings', 'activity'];

function pageFromUrl(): AppPage {
    const path = window.location.pathname.replace(/^\/|\/$/g, '');

    return PAGES.find((page) => page === path) ?? 'home';
}

/** The current screen, kept in the address so that the Back button and a reload work. */
export function usePage() {
    const [page, setCurrentPage] = useState<AppPage>(pageFromUrl);

    useEffect(() => {
        const followHistory = () => setCurrentPage(pageFromUrl());

        window.addEventListener('popstate', followHistory);

        return () => window.removeEventListener('popstate', followHistory);
    }, []);

    const setPage = useCallback((nextPage: AppPage) => {
        const path = nextPage === 'home' ? '/' : `/${nextPage}`;

        if (window.location.pathname !== path) {
            window.history.pushState(null, '', path);
        }

        setCurrentPage(nextPage);
        window.scrollTo(0, 0);
    }, []);

    return { page, setPage };
}
