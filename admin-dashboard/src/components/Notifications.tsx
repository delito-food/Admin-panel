'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Bell,
    Store,
    Bike,
    ShoppingBag,
    UtensilsCrossed,
    CheckCircle2,
    X,
    RefreshCw,
    AlertCircle,
} from 'lucide-react';

interface Notification {
    id: string;
    type: 'vendor' | 'delivery' | 'order' | 'menu';
    title: string;
    message: string;
    /** ISO time, or '' when the record has no date. */
    createdAt: string;
    /** Where clicking it goes (sent by the API). */
    href?: string;
    read: boolean;
}

interface NotificationsProps {
    isOpen: boolean;
    onClose: () => void;
    /** Lets the bell show a badge only when something is actually unread. */
    onUnreadChange?: (count: number) => void;
}

const POLL_INTERVAL_MS = 120_000; // refresh every 2 min while the tab is visible
const STORAGE_KEY = 'sangyaan:notifications';

/* ── Read / dismissed state survives reloads (per browser) ── */

type StoredState = { read: string[]; dismissed: string[] };

function loadStored(): StoredState {
    try {
        const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return {
            read: Array.isArray(parsed?.read) ? parsed.read : [],
            dismissed: Array.isArray(parsed?.dismissed) ? parsed.dismissed : [],
        };
    } catch {
        return { read: [], dismissed: [] };
    }
}

function saveStored(read: Set<string>, dismissed: Set<string>) {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ read: [...read], dismissed: [...dismissed] }));
    } catch {
        /* private mode / storage blocked — state just won't persist */
    }
}

/** Keep only ids that still exist, so storage doesn't grow forever. */
function prune(ids: Set<string>, live: Set<string>): Set<string> {
    const next = new Set<string>();
    ids.forEach(id => { if (live.has(id)) next.add(id); });
    return next;
}

function relativeTime(iso: string, now: number): string {
    if (!iso) return '';
    const diff = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
    const days = Math.floor(diff / 86400);
    if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const TYPE_META: Record<Notification['type'], { icon: React.ElementType; tone: string; fallbackHref: string }> = {
    vendor: { icon: Store, tone: '#FF9500', fallbackHref: '/verification/vendors' },
    delivery: { icon: Bike, tone: '#AF52DE', fallbackHref: '/verification/delivery' },
    menu: { icon: UtensilsCrossed, tone: '#30B0C7', fallbackHref: '/verification/menu' },
    order: { icon: ShoppingBag, tone: '#187427', fallbackHref: '/orders' },
};

export function Notifications({ isOpen, onClose, onUnreadChange }: NotificationsProps) {
    const router = useRouter();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [readIds, setReadIds] = useState<Set<string>>(() => new Set(loadStored().read));
    const [dismissed, setDismissed] = useState<Set<string>>(() => new Set(loadStored().dismissed));
    // Ticks so "5 min ago" stays right between refreshes
    const [now, setNow] = useState(() => Date.now());

    const fetchNotifications = useCallback(async () => {
        try {
            const res = await fetch('/api/notifications');
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            if (!json.success) throw new Error(json.error || 'Failed');
            const items = json.data as Notification[];
            const live = new Set(items.map(n => n.id));
            setNotifications(items);
            // Forget ids that no longer exist (approved partners, accepted orders…)
            setReadIds(prev => prune(prev, live));
            setDismissed(prev => prune(prev, live));
            setError(null);
        } catch {
            setError('Could not load notifications');
        } finally {
            setLoading(false);
            setNow(Date.now());
        }
    }, []);

    // First load, then poll — paused while the tab is in the background.
    //
    // This panel is mounted on every page of the panel, so its timer was the
    // one thing guaranteed to keep querying Firestore whether or not anyone
    // was looking. A backgrounded tab costs nothing, and coming back to it
    // refreshes straight away.
    useEffect(() => {
        let timer: ReturnType<typeof setInterval> | undefined;

        const start = () => {
            if (!timer) timer = setInterval(fetchNotifications, POLL_INTERVAL_MS);
        };
        const stop = () => {
            if (timer) clearInterval(timer);
            timer = undefined;
        };
        const onVisibility = () => {
            if (document.hidden) {
                stop();
            } else {
                fetchNotifications();
                start();
            }
        };

        fetchNotifications();
        if (!document.hidden) start();
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            stop();
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [fetchNotifications]);

    // Refresh relative times every minute while the panel is open
    useEffect(() => {
        if (!isOpen) return;
        const t = setInterval(() => setNow(Date.now()), 60_000);
        return () => clearInterval(t);
    }, [isOpen]);

    // Persist read / dismissed
    useEffect(() => {
        saveStored(readIds, dismissed);
    }, [readIds, dismissed]);

    const visible = useMemo(() => notifications.filter(n => !dismissed.has(n.id)), [notifications, dismissed]);
    const isUnread = useCallback((n: Notification) => !n.read && !readIds.has(n.id), [readIds]);
    const unreadCount = visible.filter(isUnread).length;

    useEffect(() => {
        onUnreadChange?.(unreadCount);
    }, [unreadCount, onUnreadChange]);

    const markAllAsRead = () => {
        setReadIds(prev => {
            const next = new Set(prev);
            visible.forEach(n => next.add(n.id));
            return next;
        });
    };

    const removeNotification = (id: string) => {
        setDismissed(prev => new Set(prev).add(id));
    };

    const clearAll = () => {
        setDismissed(prev => {
            const next = new Set(prev);
            visible.forEach(n => next.add(n.id));
            return next;
        });
    };

    const handleClick = (n: Notification) => {
        setReadIds(prev => new Set(prev).add(n.id));
        onClose();
        router.push(n.href || TYPE_META[n.type]?.fallbackHref || '/');
    };

    const refresh = () => {
        setLoading(true);
        fetchNotifications();
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-40"
                        onClick={onClose}
                    />

                    {/* Panel */}
                    <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.97 }}
                        transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
                        className="notif-panel"
                        role="dialog"
                        aria-label="Notifications"
                        style={{
                            position: 'absolute',
                            right: 0,
                            top: 'calc(100% + 8px)',
                            width: 380,
                            maxWidth: 'calc(100vw - 24px)',
                            // Solid: inside the frosted top bar a backdrop-filter can't blur the page
                            background: 'var(--surface-elevated)',
                            borderRadius: 14,
                            boxShadow: 'var(--shadow-md)',
                            zIndex: 50,
                            overflow: 'hidden',
                        }}
                    >
                        {/* Header */}
                        <div className="notif-head">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                <span className="notif-title">Notifications</span>
                                {unreadCount > 0 && <span className="notif-count">{unreadCount}</span>}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                {unreadCount > 0 && (
                                    <button type="button" onClick={markAllAsRead} className="notif-link">
                                        Mark all as read
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={refresh}
                                    className="notif-icon-btn"
                                    title="Refresh"
                                    aria-label="Refresh notifications"
                                >
                                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                                </button>
                            </div>
                        </div>

                        {/* Body */}
                        <div className="notif-body">
                            {loading && visible.length === 0 ? (
                                <div className="notif-empty">
                                    <RefreshCw size={22} className="animate-spin" style={{ opacity: 0.4 }} />
                                    <p>Loading…</p>
                                </div>
                            ) : error && visible.length === 0 ? (
                                <div className="notif-empty" style={{ color: 'var(--accent-error)' }}>
                                    <AlertCircle size={24} />
                                    <p>{error}</p>
                                    <button type="button" onClick={refresh} className="notif-link">Try again</button>
                                </div>
                            ) : visible.length === 0 ? (
                                <div className="notif-empty">
                                    <CheckCircle2 size={34} style={{ color: 'var(--accent-success)' }} />
                                    <p style={{ fontWeight: 600, color: 'var(--foreground)' }}>You&apos;re all caught up</p>
                                    <p>Nothing needs your attention.</p>
                                </div>
                            ) : (
                                <AnimatePresence initial={false}>
                                    {visible.map(n => {
                                        const meta = TYPE_META[n.type] ?? { icon: Bell, tone: '#8E8E93', fallbackHref: '/' };
                                        const Icon = meta.icon;
                                        const unread = isUnread(n);
                                        const when = relativeTime(n.createdAt, now);
                                        return (
                                            <motion.div
                                                key={n.id}
                                                layout
                                                initial={{ opacity: 0 }}
                                                animate={{ opacity: 1 }}
                                                exit={{ opacity: 0, height: 0 }}
                                                className={`notif-row ${unread ? 'is-unread' : ''}`}
                                                onClick={() => handleClick(n)}
                                                role="button"
                                                tabIndex={0}
                                                onKeyDown={e => { if (e.key === 'Enter') handleClick(n); }}
                                            >
                                                <span className="notif-dot" aria-hidden={!unread} title={unread ? 'Unread' : undefined} />
                                                <span className="glyph" style={{ background: meta.tone, width: 32, height: 32 }}>
                                                    <Icon size={16} strokeWidth={2.3} />
                                                </span>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div className="notif-row-top">
                                                        <p className="notif-row-title">{n.title}</p>
                                                        {when && <span className="notif-time">{when}</span>}
                                                    </div>
                                                    <p className="notif-row-msg">{n.message}</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={e => { e.stopPropagation(); removeNotification(n.id); }}
                                                    className="notif-icon-btn notif-dismiss"
                                                    aria-label="Dismiss"
                                                    title="Dismiss"
                                                >
                                                    <X size={14} />
                                                </button>
                                            </motion.div>
                                        );
                                    })}
                                </AnimatePresence>
                            )}
                        </div>

                        {/* Footer */}
                        {visible.length > 0 && (
                            <div className="notif-foot">
                                <span>Updates every 2 minutes</span>
                                <button type="button" onClick={clearAll} className="notif-link" style={{ color: 'var(--foreground-secondary)' }}>
                                    Clear all
                                </button>
                            </div>
                        )}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
