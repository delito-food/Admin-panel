import { NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { db, collections, cachedCount, cachedQuery } from '@/lib/firebase-admin';
import { withAdmin } from '@/lib/api-guard';
import { isAwaitingReview } from '@/lib/verification-state';

/**
 * The admin bell: things an admin needs to act on right now.
 *
 *   • restaurants whose documents are waiting for review
 *   • riders whose documents are waiting for review
 *   • menu items waiting for review
 *   • new orders still waiting for the restaurant (last 4 hours)
 *
 * It no longer reads the Firestore `notifications` collection. That collection
 * is the in-app inbox for restaurants and riders (payout initiated / received,
 * dispute resolved — see api/payouts, api/payout-disputes, webhooks/razorpay),
 * so admins were being shown other people's "₹… has been credited to your
 * account" messages, always as unread (those docs use `isRead`, not `read`).
 *
 * `time` is no longer sent: the panel works it out from `createdAt` so it
 * stays right between refreshes.
 *
 * ── Cost ──
 * Every open admin tab polls this every 2 minutes, on every page, so it is the
 * most-called route in the panel. It used to download the WHOLE orders,
 * vendors and delivery-partner collections on each poll (the orders cache
 * only lives 30 s) just to pick out a handful of rows — Firestore decoding of
 * the full order register is CPU work that grows with every order taken.
 * Now it asks Firestore only for what it shows (orders from the last 4 hours,
 * unverified partners, a menu count) and every tab shares one result per
 * minute.
 */

type AdminNotification = {
    id: string;
    type: 'vendor' | 'delivery' | 'order' | 'menu';
    title: string;
    message: string;
    /** ISO time the thing happened, or '' when the record has no date. */
    createdAt: string;
    /** Where clicking the notification goes. */
    href: string;
    read: boolean;
};

const MAX_PER_KIND = 10;
const RECENT_ORDER_WINDOW_MS = 4 * 60 * 60 * 1000;
/** One feed is built per minute per server instance and shared by every tab. */
const FEED_TTL_MS = 60_000;

type Doc = { id: string; [key: string]: unknown };

const tsToIso = (v: unknown): string => {
    if (!v) return '';
    const t = v as { toDate?: () => Date; _seconds?: number };
    if (typeof t.toDate === 'function') return t.toDate().toISOString();
    if (t._seconds !== undefined) return new Date(t._seconds * 1000).toISOString();
    const d = new Date(v as string | number);
    return isNaN(d.getTime()) ? '' : d.toISOString();
};

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Pair each record with the time to sort and show it by. */
const withTime = (d: Doc, ...fields: string[]) => ({
    d,
    at: fields.map(f => tsToIso(d[f])).find(Boolean) || '',
});

/** Newest first; records with no date go last. */
const byNewest = (a: { at: string }, b: { at: string }) => b.at.localeCompare(a.at);

const toDocs = (snap: FirebaseFirestore.QuerySnapshot): Doc[] =>
    snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

async function buildFeed(): Promise<AdminNotification[]> {
    const items: AdminNotification[] = [];
    const now = Date.now();

    // Small, targeted reads in parallel — never a whole collection.
    const [vendorsRes, ridersRes, menuRes, ordersRes] = await Promise.allSettled([
        db.collection(collections.vendors).where('isVerified', '==', false).get().then(toDocs),
        db.collection(collections.deliveryPersons).where('isVerified', '==', false).get().then(toDocs),
        // Aggregation count, cached with the menu-items TTL (5 min)
        cachedCount(collections.menuItems, [{ field: 'isVerified', operator: '==', value: false }]),
        db.collection(collections.orders)
            .where('createdAt', '>=', Timestamp.fromMillis(now - RECENT_ORDER_WINDOW_MS))
            .get()
            .then(toDocs),
    ]);

    // Firestore unreachable: fail, so the cache keeps serving the last good feed
    // instead of caching an empty one for a minute.
    const results = [vendorsRes, ridersRes, menuRes, ordersRes];
    if (results.every(r => r.status === 'rejected')) {
        throw (results[0] as PromiseRejectedResult).reason;
    }

    // ── 1. Restaurants waiting for document review ──
    if (vendorsRes.status === 'fulfilled') {
        vendorsRes.value
            .filter(isAwaitingReview)
            // updatedAt moves when they (re)submit documents
            .map(d => withTime(d, 'updatedAt', 'createdAt'))
            .sort(byNewest)
            .slice(0, MAX_PER_KIND)
            .forEach(({ d, at }) => {
                items.push({
                    id: `vendor-${d.id}`,
                    type: 'vendor',
                    title: 'Restaurant awaiting verification',
                    message: `${str(d.shopName) || str(d.fullName) || 'A restaurant'} submitted documents for review`,
                    createdAt: at,
                    href: '/verification/vendors',
                    read: false,
                });
            });
    } else {
        console.error('Vendor notification fetch error:', vendorsRes.reason);
    }

    // ── 2. Riders waiting for document review ──
    if (ridersRes.status === 'fulfilled') {
        ridersRes.value
            .filter(isAwaitingReview)
            .map(d => withTime(d, 'updatedAt', 'createdAt'))
            .sort(byNewest)
            .slice(0, MAX_PER_KIND)
            .forEach(({ d, at }) => {
                items.push({
                    id: `delivery-${d.id}`,
                    type: 'delivery',
                    title: 'Rider awaiting verification',
                    message: `${str(d.fullName) || str(d.name) || 'A delivery partner'} submitted documents for review`,
                    createdAt: at,
                    href: '/verification/delivery',
                    read: false,
                });
            });
    } else {
        console.error('Delivery notification fetch error:', ridersRes.reason);
    }

    // ── 3. Menu items waiting for review (one summary line) ──
    if (menuRes.status === 'fulfilled') {
        const pendingMenuItems = menuRes.value;
        if (pendingMenuItems > 0) {
            items.push({
                // The count is part of the id, so a new batch shows as unread again
                id: `menu-pending-${pendingMenuItems}`,
                type: 'menu',
                title: 'Menu items awaiting review',
                message: `${pendingMenuItems} menu item${pendingMenuItems === 1 ? '' : 's'} waiting for approval`,
                createdAt: '',
                href: '/verification/menu',
                read: false,
            });
        }
    } else {
        console.error('Menu notification fetch error:', menuRes.reason);
    }

    // ── 4. New orders still waiting for the restaurant (last 4 hours) ──
    if (ordersRes.status === 'fulfilled') {
        ordersRes.value
            .map(d => withTime(d, 'createdAt'))
            .filter(({ d }) => {
                const status = String(d.status || '').trim().toLowerCase();
                return status === 'pending' || status === 'placed';
            })
            .sort(byNewest)
            .slice(0, 20)
            .forEach(({ d, at }) => {
                items.push({
                    id: `order-${d.id}`,
                    type: 'order',
                    title: 'New order waiting for restaurant',
                    message: `${str(d.customerName) || 'A customer'} ordered from ${str(d.vendorName) || 'a restaurant'} · ₹${(Number(d.total) || 0).toLocaleString('en-IN')}`,
                    createdAt: at,
                    href: `/orders/${encodeURIComponent(d.id)}`,
                    read: false,
                });
            });
    } else {
        console.error('Orders notification fetch error:', ordersRes.reason);
    }

    // Newest first; undated items (menu summary, old records) at the end
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
}

async function handleGET() {
    try {
        // Same feed for every admin, so all open tabs share one build a minute
        const data = await cachedQuery('notifications:feed', buildFeed, FEED_TTL_MS);
        return NextResponse.json({ success: true, data });
    } catch (error) {
        console.error('Notifications fetch error:', error);
        return NextResponse.json({ success: false, error: 'Failed to fetch notifications' }, { status: 500 });
    }
}

// ── Auth ──
// Verified Firebase ID token + admin authorisation, enforced in the Node
// runtime. middleware.ts only checks that a header is present.
export const GET = withAdmin(handleGET);
