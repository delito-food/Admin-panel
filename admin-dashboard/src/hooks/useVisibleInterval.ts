'use client';

import { useEffect, useRef } from 'react';

/**
 * Run `callback` every `ms` — but only while this browser tab is visible.
 *
 * A plain setInterval keeps calling the API from background tabs forever,
 * and every call is a Vercel function invocation (billed Active CPU) that
 * nobody is looking at. This pauses while the tab is hidden and refreshes
 * straight away when the admin comes back to it.
 *
 * `callback` does NOT run on mount — load your initial data as you already do.
 */
export function useVisibleInterval(callback: () => void, ms: number) {
    const saved = useRef(callback);

    useEffect(() => {
        saved.current = callback;
    }, [callback]);

    useEffect(() => {
        let timer: ReturnType<typeof setInterval> | undefined;

        const start = () => {
            if (!timer) timer = setInterval(() => saved.current(), ms);
        };
        const stop = () => {
            if (timer) clearInterval(timer);
            timer = undefined;
        };
        const onVisibility = () => {
            if (document.hidden) {
                stop();
            } else {
                saved.current();
                start();
            }
        };

        if (!document.hidden) start();
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            stop();
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [ms]);
}
