'use client';

/**
 * New-order ring for the admin panel.
 *
 * Listens to Firestore in real time (not the bell's 2-minute poll) and, the
 * moment a customer places an order, it:
 *
 *   • rings a looping bell until an admin acknowledges it
 *   • shows a card with the order (customer → restaurant · amount)
 *   • flashes the browser tab title
 *   • shows a desktop notification when the panel isn't the focused window
 *     (if the browser allowed notifications)
 *
 * Acknowledging in one tab stops the ring in every open tab of this browser.
 * The speaker button next to the bell turns the sound on/off (remembered).
 *
 * ── Cost ──
 * One listener per open tab on `orders where createdAt >= (page load − 30 min)`.
 * Firestore bills one read per matching order once, then one per change to
 * those orders — a handful of reads per order, nothing per minute while idle.
 * Needs only the automatic single-field index on `createdAt`.
 *
 * ── Browsers & sound ──
 * Browsers block audio until the page has had a click or key press. After a
 * refresh, if an order is waiting, the card shows "Enable sound"; any click
 * anywhere on the panel also unlocks it.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { collection, onSnapshot, query, where, Timestamp, type DocumentData } from 'firebase/firestore';
import { BellRing, Volume2, VolumeX, X } from 'lucide-react';
import { db } from '@/lib/firebase';
import { useAuth } from '@/lib/auth';
import { getOrderRingUrl } from '@/lib/order-ring';

type OrderAlert = {
    id: string;
    customerName: string;
    vendorName: string;
    total: number;
    paymentMode: string;
    status: string;
    createdAt: number;
};

/** Covers phones whose clock runs a little behind (createdAt is the phone's Date()). */
const LOOKBACK_MS = 30 * 60 * 1000;
const SOUND_KEY = 'delito:order-ring:sound';
const ACK_KEY = 'delito:order-ring:acked';
const MAX_ACKED = 300;
const MAX_SHOWN = 4;
const WAITING = new Set(['pending', 'placed']);

/* ── Acknowledged ids (shared by every tab of this browser) ── */

function loadAcked(): string[] {
    try {
        const parsed = JSON.parse(window.localStorage.getItem(ACK_KEY) || '[]');
        return Array.isArray(parsed) ? parsed.filter(x => typeof x === 'string') : [];
    } catch {
        return [];
    }
}

function saveAcked(ids: string[]) {
    try {
        const all = [...loadAcked().filter(id => !ids.includes(id)), ...ids].slice(-MAX_ACKED);
        window.localStorage.setItem(ACK_KEY, JSON.stringify(all));
    } catch {
        /* storage blocked — ack still applies to this tab */
    }
}

function loadSoundOn(): boolean {
    try {
        return window.localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
        return true;
    }
}

/* ── Helpers ── */

const str = (v: unknown) => (typeof v === 'string' ? v : '');

function toMillis(v: unknown): number {
    const t = v as { toMillis?: () => number } | null;
    if (t && typeof t.toMillis === 'function') return t.toMillis();
    const d = new Date(v as string | number);
    return isNaN(d.getTime()) ? Date.now() : d.getTime();
}

function toAlert(id: string, d: DocumentData): OrderAlert {
    return {
        id,
        customerName: str(d.customerName) || 'A customer',
        vendorName: str(d.vendorName) || 'a restaurant',
        total: Number(d.total) || 0,
        paymentMode: str(d.paymentMode),
        status: str(d.status),
        createdAt: toMillis(d.createdAt),
    };
}

const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function timeLabel(ms: number) {
    return new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function shortId(id: string) {
    return `#${id.slice(-6).toUpperCase()}`;
}

function statusTone(status: string): { label: string; color: string } {
    const s = status.trim().toLowerCase();
    if (WAITING.has(s)) return { label: 'Waiting for restaurant', color: 'var(--accent-active)' };
    if (s.includes('cancel') || s.includes('reject')) return { label: status, color: 'var(--accent-error)' };
    return { label: status || 'Updated', color: 'var(--accent-success)' };
}

function showDesktopNotification(a: OrderAlert, onClick: () => void) {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted' || document.hasFocus()) return;
    try {
        const n = new Notification(`New order · ${rupees(a.total)}`, {
            body: `${a.customerName} ordered from ${a.vendorName}${a.paymentMode ? ` · ${a.paymentMode}` : ''}`,
            tag: `order-${a.id}`,
            icon: '/delito-mark.png',
            requireInteraction: true,
        });
        n.onclick = () => {
            window.focus();
            onClick();
            n.close();
        };
    } catch {
        /* some browsers only allow notifications from a service worker */
    }
}

function askNotificationPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => { /* ignored */ });
    }
}

/* ── Component ── */

export function NewOrderAlert() {
    const router = useRouter();
    const { user } = useAuth();
    const [mounted, setMounted] = useState(false);
    const [alerts, setAlerts] = useState<OrderAlert[]>([]);
    const [soundOn, setSoundOn] = useState(true);
    // true when the browser refused to play (no click on the page yet)
    const [blocked, setBlocked] = useState(false);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const ringingRef = useRef(false);

    const openOrderRef = useRef<(id: string) => void>(() => {});

    useEffect(() => {
        setMounted(true);
        setSoundOn(loadSoundOn());
        const audio = new Audio(getOrderRingUrl());
        audio.loop = true;
        audio.preload = 'auto';
        audioRef.current = audio;
        return () => {
            audio.pause();
            audioRef.current = null;
        };
    }, []);

    /* ── Live listener on new orders ── */
    useEffect(() => {
        if (!db || !user?.uid) return;
        const since = Timestamp.fromMillis(Date.now() - LOOKBACK_MS);
        const q = query(collection(db, 'orders'), where('createdAt', '>=', since));
        let first = true;

        const unsubscribe = onSnapshot(
            q,
            snap => {
                const acked = new Set(loadAcked());
                const added: OrderAlert[] = [];
                const changed = new Map<string, OrderAlert>();

                snap.docChanges().forEach(change => {
                    const a = toAlert(change.doc.id, change.doc.data());
                    if (change.type === 'added') {
                        if (acked.has(a.id)) return;
                        // On page load only flag orders still waiting for the
                        // restaurant; anything after that is genuinely new.
                        if (first && !WAITING.has(a.status.trim().toLowerCase())) return;
                        added.push(a);
                    } else if (change.type === 'modified') {
                        changed.set(a.id, a);
                    }
                });
                first = false;

                if (added.length === 0 && changed.size === 0) return;

                setAlerts(prev => {
                    const byId = new Map(prev.map(a => [a.id, a]));
                    changed.forEach((a, id) => { if (byId.has(id)) byId.set(id, a); });
                    added.forEach(a => byId.set(a.id, a));
                    return [...byId.values()].sort((x, y) => y.createdAt - x.createdAt);
                });

                added.forEach(a => showDesktopNotification(a, () => openOrderRef.current(a.id)));
            },
            error => {
                console.error('[NewOrderAlert] order listener failed:', error);
            },
        );

        return () => unsubscribe();
    }, [user?.uid]);

    /* ── Acknowledged in another tab → drop it here too ── */
    useEffect(() => {
        const onStorage = (e: StorageEvent) => {
            if (e.key === ACK_KEY) {
                const acked = new Set(loadAcked());
                setAlerts(prev => prev.filter(a => !acked.has(a.id)));
            } else if (e.key === SOUND_KEY) {
                setSoundOn(loadSoundOn());
            }
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, []);

    /* ── Ring while anything is unacknowledged ── */
    const shouldRing = soundOn && alerts.length > 0;

    const tryPlay = useCallback(() => {
        const audio = audioRef.current;
        if (!audio) return;
        audio.play()
            .then(() => setBlocked(false))
            .catch(() => setBlocked(true));
    }, []);

    useEffect(() => {
        const audio = audioRef.current;
        if (!audio) return;
        ringingRef.current = shouldRing;
        if (shouldRing) {
            if (audio.paused) {
                audio.currentTime = 0;
                tryPlay();
            }
        } else {
            audio.pause();
            audio.currentTime = 0;
            setBlocked(false);
        }
    }, [shouldRing, tryPlay]);

    // Any click / key press on the panel unlocks audio if it was blocked
    useEffect(() => {
        const unlock = () => {
            const audio = audioRef.current;
            if (ringingRef.current && audio && audio.paused) tryPlay();
        };
        window.addEventListener('pointerdown', unlock, true);
        window.addEventListener('keydown', unlock, true);
        return () => {
            window.removeEventListener('pointerdown', unlock, true);
            window.removeEventListener('keydown', unlock, true);
        };
    }, [tryPlay]);

    /* ── Flash the tab title ── */
    const count = alerts.length;
    useEffect(() => {
        if (count === 0) return;
        const flash = `🔔 ${count} new order${count === 1 ? '' : 's'}`;
        let base = document.title;
        let on = false;
        const t = window.setInterval(() => {
            if (!document.title.startsWith('🔔 ')) base = document.title;
            on = !on;
            document.title = on ? flash : base;
        }, 1000);
        return () => {
            window.clearInterval(t);
            if (document.title.startsWith('🔔 ')) document.title = base;
        };
    }, [count]);

    /* ── Actions ── */
    const acknowledge = useCallback((ids: string[]) => {
        if (ids.length === 0) return;
        saveAcked(ids);
        const gone = new Set(ids);
        setAlerts(prev => prev.filter(a => !gone.has(a.id)));
    }, []);

    const openOrder = useCallback((id: string) => {
        acknowledge([id]);
        router.push(`/orders/${encodeURIComponent(id)}`);
    }, [acknowledge, router]);

    useEffect(() => {
        openOrderRef.current = openOrder;
    }, [openOrder]);

    const toggleSound = () => {
        const next = !soundOn;
        setSoundOn(next);
        try { window.localStorage.setItem(SOUND_KEY, next ? 'on' : 'off'); } catch { /* ignored */ }
        if (next) askNotificationPermission();
    };

    const enableSound = () => {
        askNotificationPermission();
        if (!soundOn) {
            setSoundOn(true);
            try { window.localStorage.setItem(SOUND_KEY, 'on'); } catch { /* ignored */ }
        }
        tryPlay();
    };

    const shown = alerts.slice(0, MAX_SHOWN);
    const more = alerts.length - shown.length;

    const card = (
        <AnimatePresence>
            {count > 0 && (
                <motion.div
                    key="new-order-alert"
                    initial={{ opacity: 0, y: -12, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -12, scale: 0.97 }}
                    transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
                    role="alert"
                    aria-live="assertive"
                    style={{
                        position: 'fixed',
                        top: 'calc(var(--header-h, 56px) + var(--safe-top, 0px) + 10px)',
                        right: 12,
                        width: 380,
                        maxWidth: 'calc(100vw - 24px)',
                        zIndex: 70,
                        background: 'var(--surface-elevated)',
                        borderRadius: 16,
                        boxShadow: 'var(--shadow-lg)',
                        overflow: 'hidden',
                        border: '2px solid var(--primary)',
                    }}
                >
                    {/* Header */}
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '12px 14px',
                            background: 'var(--primary)',
                            color: 'var(--on-primary)',
                        }}
                    >
                        <motion.span
                            animate={shouldRing && !blocked ? { rotate: [0, -18, 18, -12, 12, 0] } : { rotate: 0 }}
                            transition={{ duration: 0.8, repeat: shouldRing && !blocked ? Infinity : 0, repeatDelay: 0.6 }}
                            style={{ display: 'flex' }}
                        >
                            <BellRing size={20} strokeWidth={2.4} />
                        </motion.span>
                        <span style={{ fontWeight: 700, fontSize: 15, flex: 1 }}>
                            {count === 1 ? 'New order!' : `${count} new orders!`}
                        </span>
                        <button
                            type="button"
                            onClick={toggleSound}
                            title={soundOn ? 'Mute new-order sound' : 'Turn new-order sound on'}
                            aria-label={soundOn ? 'Mute new-order sound' : 'Turn new-order sound on'}
                            style={{ display: 'flex', padding: 6, borderRadius: 8, color: 'inherit', background: 'rgba(255,255,255,0.16)' }}
                        >
                            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
                        </button>
                    </div>

                    {/* Sound blocked by the browser */}
                    {soundOn && blocked && (
                        <button
                            type="button"
                            onClick={enableSound}
                            style={{
                                width: '100%',
                                padding: '10px 14px',
                                background: 'var(--accent-active)',
                                color: '#fff',
                                fontWeight: 600,
                                fontSize: 13,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 8,
                            }}
                        >
                            <Volume2 size={15} /> Browser blocked the ring. Click to enable sound
                        </button>
                    )}

                    {/* Orders */}
                    <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                        {shown.map(a => {
                            const tone = statusTone(a.status);
                            return (
                                <div
                                    key={a.id}
                                    style={{
                                        display: 'flex',
                                        gap: 10,
                                        alignItems: 'flex-start',
                                        padding: '12px 14px',
                                        borderBottom: '1px solid var(--separator)',
                                    }}
                                >
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                                            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--foreground)' }}>
                                                {rupees(a.total)}
                                            </span>
                                            {a.paymentMode && (
                                                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--foreground-secondary)', textTransform: 'uppercase' }}>
                                                    {a.paymentMode}
                                                </span>
                                            )}
                                            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--foreground-tertiary)' }}>
                                                {shortId(a.id)} · {timeLabel(a.createdAt)}
                                            </span>
                                        </div>
                                        <p style={{ fontSize: 13, color: 'var(--foreground)', margin: '3px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {a.customerName} → <b>{a.vendorName}</b>
                                        </p>
                                        <p style={{ fontSize: 12, color: tone.color, margin: '2px 0 0', fontWeight: 600 }}>
                                            {tone.label}
                                        </p>
                                        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                                            <button
                                                type="button"
                                                onClick={() => openOrder(a.id)}
                                                style={{
                                                    padding: '6px 12px',
                                                    borderRadius: 8,
                                                    background: 'var(--primary)',
                                                    color: 'var(--on-primary)',
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                }}
                                            >
                                                View order
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => acknowledge([a.id])}
                                                style={{
                                                    padding: '6px 12px',
                                                    borderRadius: 8,
                                                    background: 'var(--fill)',
                                                    color: 'var(--foreground)',
                                                    fontSize: 12,
                                                    fontWeight: 600,
                                                }}
                                            >
                                                Seen
                                            </button>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => acknowledge([a.id])}
                                        aria-label="Dismiss"
                                        title="Dismiss"
                                        style={{ display: 'flex', padding: 4, borderRadius: 6, color: 'var(--foreground-tertiary)' }}
                                    >
                                        <X size={15} />
                                    </button>
                                </div>
                            );
                        })}
                        {more > 0 && (
                            <p style={{ padding: '8px 14px', fontSize: 12, color: 'var(--foreground-secondary)', margin: 0 }}>
                                +{more} more new order{more === 1 ? '' : 's'}
                            </p>
                        )}
                    </div>

                    {/* Footer */}
                    <div style={{ padding: 10, display: 'flex', gap: 8 }}>
                        <button
                            type="button"
                            onClick={() => acknowledge(alerts.map(a => a.id))}
                            style={{
                                flex: 1,
                                padding: '10px 12px',
                                borderRadius: 10,
                                background: 'var(--accent-error)',
                                color: '#fff',
                                fontSize: 13,
                                fontWeight: 700,
                            }}
                        >
                            {count === 1 ? 'Stop ring · Mark seen' : `Stop ring · Mark all ${count} seen`}
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push('/orders')}
                            style={{
                                padding: '10px 12px',
                                borderRadius: 10,
                                background: 'var(--fill)',
                                color: 'var(--foreground)',
                                fontSize: 13,
                                fontWeight: 600,
                            }}
                        >
                            All orders
                        </button>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );

    return (
        <>
            {/* Top-bar speaker: new-order sound on/off */}
            <button
                type="button"
                onClick={toggleSound}
                className="topbar-icon-btn"
                title={soundOn ? 'New-order ring is ON (click to mute)' : 'New-order ring is OFF (click to turn on)'}
                aria-label={soundOn ? 'Mute new-order ring' : 'Turn on new-order ring'}
                aria-pressed={soundOn}
                style={soundOn ? undefined : { color: 'var(--accent-error)' }}
            >
                {soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
            {/* The top bar's backdrop-filter would trap a fixed card, so portal it */}
            {mounted && createPortal(card, document.body)}
        </>
    );
}
