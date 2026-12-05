'use client';
/** Recharts donut: slices from design tokens, the total in the hole, a tooltip with the exact value and share. The legend with text is drawn by the card. */
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

export interface Slice { key: string; label: string; value: number; token: string; valueText: string; shareText: string }

export default function Donut({ slices, centerValue, centerLabel, height = 200 }: { slices: Slice[]; centerValue: string; centerLabel: string; height?: number }) {
  const data = slices.filter((s) => s.value > 0);
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart accessibilityLayer={false}>
          <Tooltip
            content={({ active, payload }) => {
              const p = active && payload?.[0]?.payload ? (payload[0].payload as Slice) : null;
              if (!p) return null;
              return (
                <div className="rounded-md border border-line bg-surface-raised px-3 py-2 text-sm shadow-e2">
                  <div className="flex items-center gap-2 text-fg-secondary"><span className="size-2.5 rounded-xs" style={{ background: `var(${p.token})` }} aria-hidden />{p.label}</div>
                  <div className="tabular text-base font-semibold text-fg">{p.valueText}</div>
                  <div className="tabular text-xs text-fg-tertiary">{p.shareText}</div>
                </div>
              );
            }}
          />
          <Pie data={data} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="92%" paddingAngle={data.length > 1 ? 2 : 0} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
            {data.map((s) => <Cell key={s.key} fill={`var(${s.token})`} aria-label={`${s.label}: ${s.valueText}`} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="tabular text-xl font-semibold leading-tight text-fg">{centerValue}</div>
          <div className="text-xs text-fg-tertiary">{centerLabel}</div>
        </div>
      </div>
    </div>
  );
}
