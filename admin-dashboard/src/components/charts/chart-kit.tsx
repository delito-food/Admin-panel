'use client';

/**
 * Shared pieces for the Apple-style charts (see /style.md):
 * number formatting, the hover card, and the headline block above a chart.
 */

/** ₹12,40,500 — full Indian grouping, no decimals. */
export function formatINR(v: number): string {
    const sign = v < 0 ? '−' : '';
    return `${sign}₹${Math.round(Math.abs(v)).toLocaleString('en-IN')}`;
}

/** ₹850 · ₹12.4k · ₹3.2L · ₹1.1Cr — for axis ticks. */
export function formatINRCompact(v: number): string {
    const sign = v < 0 ? '−' : '';
    const a = Math.abs(v);
    if (a >= 1e7) return `${sign}₹${trim(a / 1e7)}Cr`;
    if (a >= 1e5) return `${sign}₹${trim(a / 1e5)}L`;
    if (a >= 1e3) return `${sign}₹${trim(a / 1e3)}k`;
    return `${sign}₹${Math.round(a)}`;
}

function trim(n: number): string {
    return n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, '');
}

/** Hover card shown by Recharts' <Tooltip content={…} />. */
export function ChartHoverCard({
    active,
    title,
    rows,
}: {
    active?: boolean;
    title?: string;
    rows: Array<{ label: string; value: string; color?: string }>;
}) {
    if (!active || !title) return null;
    return (
        <div className="chart-hover">
            <p className="chart-hover-title">{title}</p>
            {rows.map(r => (
                <p key={r.label} className="chart-hover-row">
                    {r.color && <span className="chart-hover-dot" style={{ background: r.color }} />}
                    <span>{r.label}</span>
                    <strong>{r.value}</strong>
                </p>
            ))}
        </div>
    );
}

/** Kicker · big number · supporting line, with an optional change chip. */
export function ChartHeadline({
    kicker,
    value,
    sub,
    change,
}: {
    kicker: string;
    value: string;
    sub?: string;
    /** % change; positive renders green and up, negative red and down. */
    change?: { pct: number; label: string } | null;
}) {
    return (
        <div className="chart-headline">
            <p className="chart-kicker">{kicker}</p>
            <p className="chart-big">{value}</p>
            <p className="chart-sub">
                {change && Number.isFinite(change.pct) && (
                    <span className={`chart-change ${change.pct >= 0 ? 'is-up' : 'is-down'}`}>
                        {change.pct >= 0 ? '↑' : '↓'} {Math.abs(change.pct).toFixed(Math.abs(change.pct) < 10 ? 1 : 0)}%
                        <span className="chart-change-label"> {change.label}</span>
                    </span>
                )}
                {sub && <span>{sub}</span>}
            </p>
        </div>
    );
}
