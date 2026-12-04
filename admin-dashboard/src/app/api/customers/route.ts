import { NextResponse } from 'next/server';
import { db, collections, cachedCollection, invalidateCache } from '@/lib/firebase-admin';
import { Timestamp } from 'firebase-admin/firestore';
import { withAdmin } from '@/lib/api-guard';

// Convert Firestore Timestamp or various date formats to ISO string
function toISOString(val: unknown): string {
    if (!val) return '';
    if (val instanceof Timestamp) return val.toDate().toISOString();
    if (typeof val === 'object' && val !== null && '_seconds' in val) {
        return new Date((val as { _seconds: number })._seconds * 1000).toISOString();
    }
    if (typeof val === 'string') return val;
    if (typeof val === 'number') return new Date(val).toISOString();
    return '';
}

async function handleGET() {
    try {
        // Shared, cached reads. These were two uncached full-collection
        // downloads on every visit — every customer and every order ever —
        // which is Firestore decoding work (Vercel Active CPU) that grows
        // with the order register. The cache is shared with the dashboard,
        // reports and other routes, and writes invalidate it.
        const [customerDocs, orderDocs] = await Promise.all([
            cachedCollection(collections.customers),
            cachedCollection(collections.orders),
        ]);

        // Build a map of customer spending from orders
        const customerSpending: Record<string, { totalSpent: number; totalOrders: number; lastOrderAt: string }> = {};

        orderDocs.forEach(order => {
            const customerId = order.customerId;
            if (!customerId) return;

            if (!customerSpending[customerId]) {
                customerSpending[customerId] = { totalSpent: 0, totalOrders: 0, lastOrderAt: '' };
            }

            // Only count completed/delivered orders for spending
            if (order.status === 'Delivered' || order.status === 'Completed') {
                customerSpending[customerId].totalSpent += (order.total || order.grandTotal || 0);
            }

            customerSpending[customerId].totalOrders += 1;

            // Track latest order
            const orderDate = toISOString(order.createdAt);
            if (orderDate > customerSpending[customerId].lastOrderAt) {
                customerSpending[customerId].lastOrderAt = orderDate;
            }
        });

        const customers = customerDocs.map(data => {
            const doc = { id: data.id };
            const spending = customerSpending[doc.id] || { totalSpent: 0, totalOrders: 0, lastOrderAt: '' };

            return {
                customerId: doc.id,
                fullName: data.fullName || '',
                email: data.email || '',
                phoneNumber: data.phoneNumber || '',
                profileImageUrl: data.profileImageUrl || '',
                address: data.addresses?.[0]?.fullAddress || '',
                city: data.addresses?.[0]?.city || '',
                pincode: data.addresses?.[0]?.pincode || '',
                addresses: data.addresses || [],
                totalOrders: spending.totalOrders || data.totalOrders || 0,
                totalSpent: spending.totalSpent || 0,
                lastOrderAt: spending.lastOrderAt || toISOString(data.lastOrderAt) || '',
                registeredAt: toISOString(data.createdAt) || new Date().toISOString(),
                createdAt: toISOString(data.createdAt) || new Date().toISOString(),
                status: data.status || 'active',
            };
        });

        return NextResponse.json({ success: true, data: customers });
    } catch (error) {
        console.error('Customers fetch error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to fetch customers' },
            { status: 500 }
        );
    }
}

async function handlePATCH(request: Request) {
    try {
        const body = await request.json();
        const { customerId, updates } = body;

        if (!customerId) {
            return NextResponse.json(
                { success: false, error: 'Customer ID required' },
                { status: 400 }
            );
        }

        await db.collection(collections.customers).doc(customerId).update({
            ...updates,
            updatedAt: Timestamp.now(),
        });
        // The list reads from the shared cache, so show the change straight away
        invalidateCache(collections.customers);

        return NextResponse.json({ success: true, message: 'Customer updated' });
    } catch (error) {
        console.error('Customer update error:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to update customer' },
            { status: 500 }
        );
    }
}

// ── Auth ──
// Verified Firebase ID token + admin authorisation, enforced in the Node
// runtime. middleware.ts only checks that a header is present.
export const GET = withAdmin(handleGET);
export const PATCH = withAdmin(handlePATCH);
