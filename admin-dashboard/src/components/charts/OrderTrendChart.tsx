'use client';

import { useMemo } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { ChartHeadline, ChartHoverCard } from './chart-kit';

/** Local calendar day as "YYYY-MM-DD". */
function dayKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/**
 * Orders per day for the last 7 calendar days, Screen Time style: one bar per
 * day (days with no orders included), today in full brand green, a dashed
 * average line, and the week's total with the change from the week before.
 *
 * Replaces a version that grouped by the formatted label ("4 Dec"), sorted by
 * parsing that label back into a date (unreliable across browsers), skipped
 * days with no orders, and so showed "the last 7 days that had orders".
 */
export function OrderTrendChart({ orders }: { orders: Array<{ createdAt: string }> }) {
    const { days, total, prevTotal } = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const counts = new Map<string, number>();
        for (const o of orders) {
            const t = new Date(o.createdAt);
            if (isNaN(t.getTime())) continue;
            const k = dayKey(t);
            counts.set(k, (counts.get(k) || 0) + 1);
        }

        const build = (offset: number) => {
            const d = new Date(today);
            d.setDate(today.getDate() - offset);
            const k = dayKey(d);
            return {
                key: k,
                label: offset === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
                full: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
                orders: counts.get(k) || 0,
                isToday: offset === 0,
            };
        };

        const week = [6, 5, 4, 3, 2, 1, 0].map(build);
        const prevWeek = [13, 12, 11, 10, 9, 8, 7].map(build);
        return {
            days: week,
            total: week.reduce((s, d) => s + d.orders, 0),
            prevTotal: prevWeek.reduce((s, d) => s + d.orders, 0),
        };
    }, [orders]);

    const avg = total / 7;
    const change = prevTotal > 0 ? { pct: ((total - prevTotal) / prevTotal) * 100, label: 'vs previous 7 days' } : null;

    return (
        <div>
            <div className="chart-panel-head">
                <ChartHeadline
                    kicker="Orders · last 7 days"
                    value={total.toLocaleString('en-IN')}
                    sub={`${avg.toFixed(avg < 10 ? 1 : 0)} a day on average`}
                    change={change}
                />
            </div>

            <div className="chart-container" style={{ height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={days} margin={{ top: 12, right: 0, left: 0, bottom: 0 }} barCategoryGap="22%">
                        <CartesianGrid vertical={false} />
                        <XAxis
                            dataKey="label"
                            axisLine={false}
                            tickLine={false}
                            tickMargin={8}
                            interval={0}
                            tick={{ fill: 'var(--foreground-tertiary)', fontSize: 11 }}
                        />
                        <YAxis
                            orientation="right"
                            axisLine={false}
                            tickLine={false}
                            width={36}
                            tickCount={4}
                            allowDecimals={false}
                            tick={{ fill: 'var(--foreground-tertiary)', fontSize: 11 }}
                        />
                        {total > 0 && (
                            <ReferenceLine
                                y={avg}
                                stroke="var(--foreground-tertiary)"
                                strokeDasharray="4 4"
                                strokeOpacity={0.7}
                                label={{ value: 'avg', position: 'insideTopLeft', fill: 'var(--foreground-tertiary)', fontSize: 11 }}
                            />
                        )}
                        <Tooltip
                            cursor={{ fill: 'var(--fill)', radius: 8 }}
                            content={({ active, payload }) => {
                                const d = payload?.[0]?.payload as (typeof days)[number] | undefined;
                                return (
                                    <ChartHoverCard
                                        active={active}
                                        title={d?.full}
                                        rows={d ? [{ label: 'Orders', value: d.orders.toLocaleString('en-IN'), color: 'var(--primary)' }] : []}
                                    />
                                );
                            }}
                        />
                        <Bar dataKey="orders" radius={[6, 6, 2, 2]} maxBarSize={40} animationDuration={600}>
                            {days.map(d => (
                                <Cell key={d.key} fill="var(--primary)" fillOpacity={d.isToday ? 1 : 0.38} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
