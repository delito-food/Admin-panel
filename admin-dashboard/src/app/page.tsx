'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Store,
  Bike,
  Users,
  ShoppingBag,
  ChevronRight,
  Loader2,
  IndianRupee,
  CheckCircle2,
  Clock,
  XCircle,
  Star,
  UserPlus,
  RefreshCw
} from 'lucide-react';
import Link from 'next/link';
import { useApi, DashboardStats, Order, EarningsData } from '@/hooks/useApi';
import { RevenueTrendChart } from '@/components/charts/RevenueTrendChart';

// Status / series colours — unchanged from the existing theme
const C = {
  primary: '#187427',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  blue: '#3B82F6',
  purple: '#8B5CF6',
};

const fadeUp = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, ease: [0.32, 0.72, 0, 1] as const },
};

// Loading skeleton — same shapes as the page, so nothing jumps
function LoadingSkeleton() {
  return (
    <div className="dash" aria-busy="true">
      <div>
        <div className="skeleton" style={{ height: 14, width: 140, marginBottom: 10 }} />
        <div className="skeleton" style={{ height: 34, width: 220 }} />
      </div>
      <div className="earn-grid">
        {[1, 2, 3, 4].map(i => <div key={i} className="skeleton" style={{ height: 260, borderRadius: 18 }} />)}
      </div>
      <div className="metric-grid">
        {[1, 2, 3, 4, 5].map(i => <div key={i} className="skeleton" style={{ height: 96, borderRadius: 18 }} />)}
      </div>
      <div className="skeleton" style={{ height: 320, borderRadius: 18 }} />
    </div>
  );
}

// Stat tile — grey caption, big number, small coloured glyph
function StatCard({
  title,
  value,
  subValue,
  icon: Icon,
  color = 'primary'
}: {
  title: string;
  value: string;
  subValue?: string;
  icon: React.ElementType;
  color?: 'primary' | 'success' | 'warning' | 'error' | 'blue';
}) {
  return (
    <motion.div {...fadeUp} className="metric-tile">
      <div className="metric-tile-top">
        <span className="metric-label" title={title}>{title}</span>
        <span className="glyph" style={{ background: C[color] }}>
          <Icon size={15} strokeWidth={2.4} />
        </span>
      </div>
      <p className="metric-value">{value}</p>
      {subValue && <p className="metric-sub">{subValue}</p>}
    </motion.div>
  );
}

const fmtInr = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });

function Row({ label, value, sign, color, indent, bold }: { label: string; value: number; sign?: '+' | '−'; color?: string; indent?: boolean; bold?: boolean }) {
  return (
    <div className="ledger-row" style={{ fontSize: indent ? '0.75rem' : '0.8125rem', fontWeight: bold ? 600 : 400 }}>
      <span style={{ color: color || 'var(--foreground-secondary)', paddingLeft: indent ? 10 : 0 }}>{label}</span>
      <span style={{ color: color || 'var(--foreground-secondary)', fontWeight: bold ? 600 : 500 }}>{sign ?? ''}₹{fmtInr(Math.abs(value))}</span>
    </div>
  );
}

// Earnings Card — Delito's real earning and how it is made up
// (the maths lives in src/lib/order-breakdown.ts)
function EarningsCard({
  title,
  earnings,
  subtitle,
  selected,
}: {
  title: string;
  earnings: EarningsData;
  subtitle: string;
  /** On phones only the selected period is shown (see the segmented control). */
  selected: boolean;
}) {
  const fmt = fmtInr;
  const commission = earnings.commission || 0;
  const customerFees = (earnings.customerDeliveryFees || 0) + (earnings.platformFees || 0);
  const riderPay = earnings.partnerDeliveryPayouts || 0;
  const discounts = earnings.delitoFundedDiscounts || 0;
  const other = earnings.otherAdjustments || 0;
  const refunds = earnings.refunds || 0;
  const marked = earnings.markedFulfilledCount || 0;
  const net = earnings.netPlatformEarning || 0;
  const netColor = net < 0 ? C.error : C.success;

  return (
    <motion.div {...fadeUp} className={`glass-card earn-card ${selected ? 'is-selected' : ''}`}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <p style={{ fontSize: '1.0625rem', fontWeight: 600, letterSpacing: '-0.015em', color: 'var(--foreground)' }}>{title}</p>
        <p style={{ fontSize: '0.75rem', color: 'var(--foreground-secondary)' }}>{subtitle}</p>
      </div>

      {/* Headline */}
      <div style={{ margin: '10px 0 14px' }}>
        <p
          style={{ fontSize: '0.8125rem', color: 'var(--foreground-secondary)' }}
          title="What stays with Delito after paying vendors, riders, GST and Delito-funded discounts"
        >
          Delito earnings (net)
        </p>
        <p className="tabular" style={{ fontSize: '2rem', fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.15, color: netColor }}>
          {net < 0 ? '−' : ''}₹{fmt(Math.abs(net))}
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--separator)', paddingTop: 12 }}>
        {/* Where the customer's money went */}
        <div className="ledger-row" style={{ fontWeight: 600, paddingBottom: 6 }}>
          <span style={{ color: 'var(--foreground)' }}>Total GMV (customer paid)</span>
          <span style={{ color: 'var(--foreground)' }}>₹{fmt(earnings.gmv)}</span>
        </div>
        <Row label="To vendors" value={earnings.vendorPayout} color={C.warning} />
        <Row label="To delivery partners" value={riderPay + (earnings.tips || 0)} color={C.blue} />
        <Row label="GST to govt (bills + commission)" value={(earnings.customerGst || 0) + (earnings.gstOnCommission || 0)} />

        {/* How the earning is made up */}
        <div style={{ marginTop: 6, paddingTop: 10, borderTop: '1px solid var(--separator)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Row label="Commission from vendors (ex-GST)" value={commission} sign="+" color={C.success} bold />
          <Row label="Delivery, surge & platform fees" value={customerFees} sign="+" indent />
          <Row label="Rider pay" value={riderPay} sign="−" indent color={C.error} />
          {discounts > 0 && <Row label="Discounts Delito funded" value={discounts} sign="−" indent color={C.error} />}
          {Math.abs(other) >= 1 && <Row label="Rounding & other" value={other} sign={other < 0 ? '−' : '+'} indent />}
          <div className="ledger-row" style={{ fontWeight: 700, paddingTop: 4 }}>
            <span style={{ color: 'var(--foreground)' }}>= Delito earnings</span>
            <span style={{ color: netColor }}>{net < 0 ? '−' : ''}₹{fmt(Math.abs(net))}</span>
          </div>
        </div>

        {refunds > 0 && (
          <div
            className="ledger-row"
            style={{ fontSize: '0.75rem', marginTop: 2 }}
            title="Refunded or waived to customers on these orders. Not deducted above — who bears each refund is set when it is issued."
          >
            <span style={{ color: '#B45309' }}>⚠ Refunded on these orders</span>
            <span style={{ color: '#B45309' }}>₹{fmt(refunds)}</span>
          </div>
        )}

        {/* Orders count */}
        <div className="ledger-row" style={{ marginTop: 6, paddingTop: 10, borderTop: '1px solid var(--separator)' }}>
          <span style={{ color: 'var(--foreground-secondary)' }}>Fulfilled orders{marked > 0 ? ` (incl. ${marked} marked)` : ''}</span>
          <span style={{ color: 'var(--foreground)', fontWeight: 600 }}>{earnings.orderCount}</span>
        </div>
      </div>
    </motion.div>
  );
}

// 2 × 2 metric panel (vendors, riders, customers)
function QuadPanel({
  title,
  icon: Icon,
  tone,
  href,
  cells,
}: {
  title: string;
  icon: React.ElementType;
  tone: string;
  href?: string;
  cells: Array<{ label: string; value: React.ReactNode; color?: string; hint?: string; title?: string }>;
}) {
  return (
    <motion.div {...fadeUp} className="glass-card">
      <div className="panel-head">
        <span className="panel-title">
          <span className="glyph" style={{ background: tone }}><Icon size={15} strokeWidth={2.4} /></span>
          {title}
        </span>
        {href && <Link href={href} className="link-more">See all <ChevronRight size={15} /></Link>}
      </div>
      <div className="quad">
        {cells.map(c => (
          <div key={c.label} className="quad-cell" title={c.title}>
            <p className="quad-label">{c.label}</p>
            <p className="quad-value" style={c.color ? { color: c.color } : undefined}>{c.value}</p>
            {c.hint && <p className="quad-hint">{c.hint}</p>}
          </div>
        ))}
      </div>
    </motion.div>
  );
}

// Top Performers Card
function TopPerformersCard({
  title,
  performers,
  icon: Icon,
  color,
  href,
  unit = 'orders',
  rowHref,
}: {
  title: string;
  performers: Array<{ id: string; name: string; totalOrders: number; revenue: number; rating: number; deliveryPay?: number; tips?: number; incentives?: number }>;
  icon: React.ElementType;
  color: string;
  href: string;
  /** "orders" for vendors, "deliveries" for riders. */
  unit?: string;
  /** Link each row to its profile, e.g. id => `/users/delivery/${id}`. */
  rowHref?: (id: string) => string;
}) {
  // ₹850 below a thousand (₹0.9k hid the real figure), ₹12.4k above it.
  const money = (v: number) => v >= 1000
    ? `₹${(v / 1000).toFixed(1)}k`
    : `₹${Math.round(v).toLocaleString('en-IN')}`;
  const breakdown = (p: { deliveryPay?: number; tips?: number; incentives?: number }) =>
    p.deliveryPay === undefined ? undefined
      : `Delivery pay ₹${(p.deliveryPay || 0).toLocaleString('en-IN')} + tips ₹${(p.tips || 0).toLocaleString('en-IN')} + incentives ₹${(p.incentives || 0).toLocaleString('en-IN')}`;
  const medal = ['#FFCC00', '#C7C7CC', '#D9A066'];

  return (
    <motion.div {...fadeUp} className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
      <div className="panel-head" style={{ padding: '16px 18px 4px', marginBottom: 0 }}>
        <span className="panel-title">
          <span className="glyph" style={{ background: color }}><Icon size={15} strokeWidth={2.4} /></span>
          {title}
        </span>
        <Link href={href} className="link-more">See all <ChevronRight size={15} /></Link>
      </div>

      {performers.length === 0 ? (
        <p style={{ fontSize: '0.875rem', color: 'var(--foreground-secondary)', textAlign: 'center', padding: '28px 0' }}>No data yet</p>
      ) : (
        <div style={{ paddingBottom: 6 }}>
          {performers.slice(0, 5).map((p, i) => {
            const body = (
              <>
                <span className="rank" style={i < 3 ? { background: medal[i], color: '#1D1D1F' } : undefined}>{i + 1}</span>
                <div className="list-row-main">
                  <p className="list-row-title">{p.name}</p>
                  <p className="list-row-sub">{p.totalOrders} {unit}</p>
                </div>
                <div className="list-row-trail" title={breakdown(p)}>
                  <p style={{ fontSize: '0.9375rem', fontWeight: 600, color: 'var(--foreground)' }}>{money(p.revenue)}</p>
                  {p.rating > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: '0.75rem', color: 'var(--foreground-secondary)' }}>
                      <Star size={11} color={C.warning} fill={C.warning} /> {p.rating.toFixed(1)}
                    </span>
                  )}
                </div>
              </>
            );
            return rowHref ? (
              <Link key={p.id} href={rowHref(p.id)} className="list-row">{body}</Link>
            ) : (
              <div key={p.id} className="list-row">{body}</div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

const statusLabel = (status: string) => status.replace(/_/g, ' ');

const getStatusBadge = (status: string) => {
  switch (status.toLowerCase()) {
    case 'delivered':
      return 'badge-approved';
    case 'preparing':
      return 'badge-pending';
    case 'cancelled':
      return 'badge-rejected';
    default:
      return 'badge-active';
  }
};

// Recent Order Row (desktop table)
function RecentOrderRow({
  id,
  customer,
  vendor,
  amount,
  status,
  time
}: {
  id: string;
  customer: string;
  vendor: string;
  amount: string;
  status: string;
  time: string;
}) {
  return (
    <tr>
      <td>
        <Link href={`/orders/${encodeURIComponent(id)}`} style={{ fontWeight: 600, color: 'var(--primary)' }}>#{id.slice(-6)}</Link>
      </td>
      <td>{customer}</td>
      <td>{vendor}</td>
      <td style={{ fontWeight: 600 }}>{amount}</td>
      <td>
        <span className={`badge ${getStatusBadge(status)}`}>{statusLabel(status)}</span>
      </td>
      <td style={{ color: 'var(--foreground-secondary)' }}>{time}</td>
    </tr>
  );
}

// Format time ago
function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (hours < 24) return `${hours} hr ago`;
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

type Period = 'today' | 'thisWeek' | 'thisMonth' | 'allTime';

const PERIODS: Array<{ key: Period; label: string; title: string; subtitle: string }> = [
  { key: 'today', label: 'Today', title: 'Today', subtitle: 'Since midnight (IST)' },
  { key: 'thisWeek', label: 'Week', title: 'This week', subtitle: 'Since Sunday (IST)' },
  { key: 'thisMonth', label: 'Month', title: 'This month', subtitle: 'Since the 1st (IST)' },
  { key: 'allTime', label: 'All time', title: 'All time', subtitle: 'Total Delito earnings' },
];

export default function DashboardPage() {
  const { data: dashboardData, loading: dashboardLoading, refetch: refetchDashboard } = useApi<DashboardStats>('/api/dashboard');
  const { data: recentOrders, loading: ordersLoading, refetch: refetchOrders } = useApi<Order[]>('/api/orders?limit=100');
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState<Period>('today');
  // Time the summary arrived, for the "Updated n min ago" note (kept out of render for purity)
  const [renderedAt, setRenderedAt] = useState(() => Date.now());

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchDashboard(), refetchOrders()]);
    setRenderedAt(Date.now());
    setRefreshing(false);
  };

  const todayLabel = useMemo(
    () => new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }),
    []
  );

  // Default empty earnings data (matches new API structure)
  const emptyEarnings = {
    gmv: 0, subtotal: 0, customerDeliveryFees: 0, partnerDeliveryPayouts: 0,
    deliveryFeeProfit: 0, commission: 0, gstOnCommission: 0,
    platformCommissionEarning: 0, netPlatformEarning: 0, vendorPayout: 0, orderCount: 0,
  };

  // Extract data from API response
  const platformEarnings = dashboardData?.platformEarnings || { today: emptyEarnings, thisWeek: emptyEarnings, thisMonth: emptyEarnings, allTime: emptyEarnings };
  const ordersOverview = dashboardData?.ordersOverview || { total: 0, completed: 0, markedFulfilled: 0, pending: 0, cancelled: 0, avgOrderValue: 0 };
  const vendorStats = dashboardData?.vendorStats || { total: 0, verified: 0, suspended: 0, online: 0, topPerformers: [] };
  const deliveryStats = dashboardData?.deliveryStats || { total: 0, verified: 0, suspended: 0, online: 0, topPerformers: [] };
  const customerMetrics = dashboardData?.customerMetrics || { total: 0, newThisMonth: 0, activeThisMonth: 0, retentionRate: 0, retentionBase: 0, retainedCustomers: 0 };
  const retentionBase = customerMetrics.retentionBase ?? 0;
  const revenueTrend = dashboardData?.revenueTrend || [];
  const pendingVerifications = dashboardData?.verification || { pendingVendors: 0, pendingDeliveryPersons: 0 };

  if (dashboardLoading) {
    return <LoadingSkeleton />;
  }

  // The summary is cached on the server for up to ~2 minutes, so say how fresh it is
  const generatedAt = dashboardData?.generatedAt ? new Date(dashboardData.generatedAt).getTime() : 0;
  const ageMin = generatedAt ? Math.max(0, Math.floor((renderedAt - generatedAt) / 60_000)) : -1;
  const updatedLabel = ageMin < 0 ? '' : ageMin === 0 ? 'Updated just now' : `Updated ${ageMin} min ago`;

  const pct = (n: number) => `${ordersOverview.total > 0 ? ((n / ordersOverview.total) * 100).toFixed(1) : 0}%`;
  const orders = recentOrders?.slice(0, 8) ?? [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="dash"
    >
      {/* Header */}
      <header className="dash-head">
        <div>
          <p className="dash-eyebrow">{todayLabel}</p>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            Platform analytics and performance overview
            {updatedLabel && <span style={{ color: 'var(--foreground-tertiary)' }}> · {updatedLabel}</span>}
          </p>
        </div>
        <div className="dash-chips">
          {pendingVerifications.pendingVendors > 0 && (
            <Link href="/verification/vendors" className="status-chip" style={{ background: 'rgba(245,158,11,0.15)', color: '#B45309' }}>
              <Store size={14} /> {pendingVerifications.pendingVendors} restaurants to verify
            </Link>
          )}
          {pendingVerifications.pendingDeliveryPersons > 0 && (
            <Link href="/verification/delivery" className="status-chip" style={{ background: 'rgba(59,130,246,0.13)', color: '#1D4ED8' }}>
              <Bike size={14} /> {pendingVerifications.pendingDeliveryPersons} riders to verify
            </Link>
          )}
          <button onClick={handleRefresh} disabled={refreshing} className="btn btn-outline">
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      {/* Platform Earnings */}
      <section>
        <div className="dash-section-head">
          <h2 className="dash-section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IndianRupee size={20} strokeWidth={2.4} /> Earnings
          </h2>
        </div>
        {/* Phones: pick one period at a time */}
        <div className="segmented earn-switch" role="tablist" aria-label="Earnings period">
          {PERIODS.map(p => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={period === p.key}
              className={period === p.key ? 'active' : ''}
              onClick={() => setPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="earn-grid">
          {PERIODS.map(p => (
            <EarningsCard
              key={p.key}
              title={p.title}
              subtitle={p.subtitle}
              earnings={platformEarnings[p.key]}
              selected={period === p.key}
            />
          ))}
        </div>
      </section>

      {/* Orders Overview */}
      <section>
        <div className="dash-section-head">
          <h2 className="dash-section-title">Orders</h2>
          <Link href="/orders" className="link-more">See all <ChevronRight size={15} /></Link>
        </div>
        <div className="metric-grid">
          <StatCard title="Total orders" value={ordersOverview.total.toLocaleString()} icon={ShoppingBag} color="primary" />
          <StatCard title={ordersOverview.markedFulfilled ? `Fulfilled · ${ordersOverview.markedFulfilled} marked` : 'Fulfilled'} value={ordersOverview.completed.toLocaleString()} subValue={`${pct(ordersOverview.completed)} of all orders`} icon={CheckCircle2} color="success" />
          <StatCard title="Pending" value={ordersOverview.pending.toLocaleString()} icon={Clock} color="warning" />
          <StatCard title="Cancelled" value={ordersOverview.cancelled.toLocaleString()} subValue={`${pct(ordersOverview.cancelled)} of all orders`} icon={XCircle} color="error" />
          <StatCard title="Avg. order value" value={`₹${ordersOverview.avgOrderValue.toLocaleString('en-IN', { maximumFractionDigits: 1 })}`} icon={IndianRupee} color="blue" />
        </div>
      </section>

      {/* Revenue / earnings / orders trend */}
      <motion.section {...fadeUp} className="glass-card">
        <RevenueTrendChart data={revenueTrend} />
      </motion.section>

      {/* Vendors, Delivery, Customers */}
      <section className="panel-grid">
        <QuadPanel
          title="Restaurants"
          icon={Store}
          tone="#FF9500"
          href="/users/vendors"
          cells={[
            { label: 'Total', value: vendorStats.total },
            { label: 'Verified', value: vendorStats.verified, color: C.success },
            { label: 'Online now', value: vendorStats.online, color: C.blue },
            { label: 'Suspended', value: vendorStats.suspended, color: C.error },
          ]}
        />
        <QuadPanel
          title="Delivery partners"
          icon={Bike}
          tone="#AF52DE"
          href="/users/delivery"
          cells={[
            { label: 'Total', value: deliveryStats.total },
            { label: 'Verified', value: deliveryStats.verified, color: C.success },
            { label: 'Online now', value: deliveryStats.online, color: C.blue },
            { label: 'Suspended', value: deliveryStats.suspended, color: C.error },
          ]}
        />
        <QuadPanel
          title="Customers"
          icon={Users}
          tone="#FF2D55"
          href="/users/customers"
          cells={[
            { label: 'Total customers', value: customerMetrics.total.toLocaleString('en-IN') },
            {
              label: 'New this month',
              value: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><UserPlus size={16} /> {customerMetrics.newThisMonth}</span>,
              color: C.success,
            },
            {
              label: 'Active this month',
              value: customerMetrics.activeThisMonth.toLocaleString(),
              color: C.blue,
              hint: 'Placed an order since the 1st',
            },
            {
              label: 'Retention (30 days)',
              // No customers 31–60 days ago means there is nothing to measure yet
              value: retentionBase > 0 ? `${customerMetrics.retentionRate.toFixed(1)}%` : '—',
              color: '#B45309',
              hint: retentionBase > 0
                ? `${(customerMetrics.retainedCustomers ?? 0).toLocaleString('en-IN')} of ${retentionBase.toLocaleString('en-IN')} came back`
                : 'Not enough order history yet',
              title: 'Of the customers who ordered 31–60 days ago, the share who ordered again in the last 30 days.',
            },
          ]}
        />
      </section>

      {/* Top Performers */}
      <section className="panel-grid">
        <TopPerformersCard
          title="Top restaurants"
          performers={vendorStats.topPerformers}
          icon={Store}
          color="#FF9500"
          href="/users/vendors"
        />
        <TopPerformersCard
          title="Top earning riders"
          performers={deliveryStats.topPerformers}
          icon={Bike}
          color="#AF52DE"
          href="/users/delivery"
          unit="deliveries"
          rowHref={(id) => `/users/delivery/${id}`}
        />
      </section>

      {/* Recent Orders */}
      <section>
        <div className="dash-section-head">
          <h2 className="dash-section-title">Recent orders</h2>
          <Link href="/orders" className="link-more">See all <ChevronRight size={15} /></Link>
        </div>

        <motion.div {...fadeUp} className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
          {ordersLoading ? (
            <div style={{ padding: 32, display: 'flex', justifyContent: 'center' }}>
              <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--primary)' }} />
            </div>
          ) : orders.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon"><ShoppingBag size={26} /></div>
              <p className="empty-state-title">No orders yet</p>
            </div>
          ) : (
            <>
              {/* Tablet & desktop: table */}
              <div className="only-desktop" style={{ overflowX: 'auto' }}>
                <table className="table-premium">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Restaurant</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => (
                      <RecentOrderRow key={order.orderId} id={order.orderId} customer={order.customerName} vendor={order.vendorName} amount={`₹${order.total.toLocaleString()}`} status={order.status} time={formatTimeAgo(order.createdAt)} />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Phones: list rows */}
              <div className="only-mobile">
                {orders.map((order) => (
                  <Link key={order.orderId} href={`/orders/${encodeURIComponent(order.orderId)}`} className="list-row">
                    <div className="list-row-main">
                      <p className="list-row-title">
                        <span style={{ color: 'var(--primary)', fontWeight: 600 }}>#{order.orderId.slice(-6)}</span> · {order.customerName}
                      </p>
                      <p className="list-row-sub">{order.vendorName} · {formatTimeAgo(order.createdAt)}</p>
                    </div>
                    <div className="list-row-trail" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                      <span style={{ fontWeight: 600, fontSize: '0.9375rem' }}>₹{order.total.toLocaleString()}</span>
                      <span className={`badge ${getStatusBadge(order.status)}`}>{statusLabel(order.status)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}
        </motion.div>
      </section>
    </motion.div>
  );
}
