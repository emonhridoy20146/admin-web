'use client';
/** Recharts horizontal bars (ranking): label on the left, the exact value at the end of each bar, one token colour. */
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface HRow { key: string; label: string; value: number; valueText: string; sub?: string; token?: string }

export default function HBars({ rows, token = '--chart-1', labelWidth = 104, rowHeight = 34 }: { rows: HRow[]; token?: string; labelWidth?: number; rowHeight?: number }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, rows.length * rowHeight + 8)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 84, bottom: 0, left: 0 }} barCategoryGap="22%">
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width={labelWidth} tick={{ fill: 'var(--fg-secondary)', fontSize: 13 }} interval={0} />
        <Tooltip
          cursor={{ fill: 'var(--surface-hover)', radius: 4 }}
          content={({ active, payload }) => {
            const p = active && payload?.[0]?.payload ? (payload[0].payload as HRow) : null;
            if (!p) return null;
            return (
              <div className="rounded-md border border-line bg-surface-raised px-3 py-2 text-sm shadow-e2">
                <div className="text-fg-tertiary">{p.label}</div>
                <div className="tabular text-base font-semibold text-fg">{p.valueText}</div>
                {p.sub && <div className="text-xs text-fg-tertiary">{p.sub}</div>}
              </div>
            );
          }}
        />
        <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
          {rows.map((r) => <Cell key={r.key} fill={`var(${r.token ?? token})`} />)}
          <LabelList dataKey="valueText" position="right" style={{ fill: 'var(--fg)', fontSize: 12, fontWeight: 600 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
