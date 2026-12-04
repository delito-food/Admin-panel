'use client';

import { useId, useMemo, useState } from 'react';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { ChartHeadline, ChartHoverCard, formatINR, formatINRCompact } from './chart-kit';

type Metric = 'revenue' | 'earnings' | 'orders';

const METRICS: Array<{ key: Metric; label: string; kicker: string }> = [
    { key: 'revenue', label: 'Revenue', kicker: 'Revenue' },
    { key: 'earnings', label: 'Earnings', kicker: 'Delito earnings' },
    { key: 'orders', label: 'Orders', kicker: 'Fulfilled orders' },
];

export interface RevenuePoint {
    /** IST calendar day, "YYYY-MM-DD" (from /api/dashboard revenueTrend). */
    date: string;
    revenue: number;
    orders: number;
    platformEarnings: number;
}

/**
 * Dashboard trend, Apple Stocks style: one metric at a time (switchable),
 * the period total as a headline, a single smooth line with a soft fill,
 * a dashed average line, and a y-axis on the right.
 */
export function RevenueTrendChart({ data, days = 30 }: { data: RevenuePoint[]; days?: number }) {
    const [metric, setMetric] = useState<Metric>('revenue');
    const gradientId = `rev-grad-${useId().replace(/:/g, '')}`;

    const points = useMemo(
        () =>
            data.map(d => {
                const dt = new Date(`${d.date}T00:00:00`);
                return {
                    key: d.date,
                    label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
                    full: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
                    revenue: d.revenue || 0,
                    earnings: d.platformEarnings || 0,
                    orders: d.orders || 0,
                };
            }),
        [data]
    );

    // Evenly spaced date labels, counted back from today so the last one is today
    const tickStep = Math.max(1, Math.ceil(points.length / 6));
    const ticks = points.filter((_, i) => (points.length - 1 - i) % tickStep === 0).map(p => p.label);

    const isMoney = metric !== 'orders';
    const fmt = (v: number) => (isMoney ? formatINR(v) : Math.round(v).toLocaleString('en-IN'));
    const meta = METRICS.find(m => m.key === metric)!;

    const total = points.reduce((s, p) => s + p[metric], 0);
    const avg = points.length ? total / points.length : 0;
    const best = points.reduce<(typeof points)[number] | null>((b, p) => (!b || p[metric] > b[metric] ? p : b), null);
    const hasData = points.some(p => p[metric] !== 0);

    const sub = hasData
        ? `${fmt(avg)} a day on average${best && best[metric] > 0 ? ` · best day ${best.full}` : ''}`
        : 'Nothing in this period yet';

    return (
        <div>
            <div className="chart-panel-head">
                <ChartHeadline kicker={`${meta.kicker} · last ${days} days`} value={fmt(total)} sub={sub} />
                <div className="segmented" role="tablist" aria-label="Chart metric">
                    {METRICS.map(m => (
                        <button
                            key={m.key}
                            type="button"
                            role="tab"
                            aria-selected={metric === m.key}
                            className={metric === m.key ? 'active' : ''}
                            onClick={() => setMetric(m.key)}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="chart-container" style={{ height: 260 }}>
                {hasData ? (
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={points} margin={{ top: 12, right: 0, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
                                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} />
                            <XAxis
                                dataKey="label"
                                axisLine={false}
                                tickLine={false}
                                tickMargin={8}
                                // Let Recharts drop labels that would collide, so phones show
                                // fewer dates instead of overlapping ones
                                ticks={ticks}
                                interval="preserveStartEnd"
                                minTickGap={24}
                                padding={{ left: 14, right: 6 }}
                                tick={{ fill: 'var(--foreground-tertiary)', fontSize: 11 }}
                            />
                            <YAxis
                                orientation="right"
                                axisLine={false}
                                tickLine={false}
                                width={54}
                                tickCount={4}
                                allowDecimals={false}
                                tick={{ fill: 'var(--foreground-tertiary)', fontSize: 11 }}
                                tickFormatter={(v: number) => (isMoney ? formatINRCompact(v) : String(v))}
                            />
                            <ReferenceLine
                                y={avg}
                                stroke="var(--foreground-tertiary)"
                                strokeDasharray="4 4"
                                strokeOpacity={0.7}
                                label={{ value: 'avg', position: 'insideTopLeft', fill: 'var(--foreground-tertiary)', fontSize: 11 }}
                            />
                            <Tooltip
                                cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1 }}
                                content={({ active, payload }) => {
                                    const p = payload?.[0]?.payload as (typeof points)[number] | undefined;
                                    return (
                                        <ChartHoverCard
                                            active={active}
                                            title={p?.full}
                                            rows={p ? [
                                                { label: meta.label, value: fmt(p[metric]), color: 'var(--primary)' },
                                                ...(metric !== 'orders' ? [{ label: 'Orders', value: p.orders.toLocaleString('en-IN') }] : []),
                                            ] : []}
                                        />
                                    );
                                }}
                            />
                            <Area
                                type="monotone"
                                dataKey={metric}
                                stroke="var(--primary)"
                                strokeWidth={2.5}
                                fill={`url(#${gradientId})`}
                                dot={false}
                                activeDot={{ r: 5, fill: 'var(--primary)', stroke: 'var(--surface)', strokeWidth: 2 }}
                                animationDuration={600}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="empty-state" style={{ height: '100%', padding: 0 }}>
                        <p className="empty-state-title">No {meta.label.toLowerCase()} yet</p>
                        <p className="empty-state-description">The trend appears once orders come in.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
