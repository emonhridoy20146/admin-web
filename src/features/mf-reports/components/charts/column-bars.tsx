'use client';
/**
 * Recharts vertical bars, one or more series side by side (this period next to the previous one, collected next to
 * arrears). Colours are design tokens (CSS variable names); a series marked `dim` is drawn at low opacity. The legend
 * under the chart names every series in words and the tooltip shows the exact money, so colour is never the only cue.
 * Loaded with next/dynamic: Recharts stays out of the shell bundle.
 */
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface ColSeries { key: string; label: string; token: string; dim?: boolean }
export interface ColRow { key: string; label: string; title?: string; values: Record<string, number>; /** series key → text under the value in the tooltip */ notes?: Record<string, string>; tokens?: Record<string, string> }

export default function ColumnBars({ rows, series, axisFormat, valueFormat, height = 240, hideLegend }: { rows: ColRow[]; series: ColSeries[]; axisFormat: (v: number) => string; valueFormat: (v: number) => string; height?: number; hideLegend?: boolean }) {
  const data = rows.map((r) => ({ ...r, ...Object.fromEntries(series.map((s) => [s.key, r.values[s.key] ?? 0])) }));
  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }} barCategoryGap={series.length > 1 ? '18%' : '26%'} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--fg-tertiary)', fontSize: 12 }} dy={6} interval="preserveStartEnd" minTickGap={10} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--fg-tertiary)', fontSize: 12 }} tickFormatter={axisFormat} width={64} />
          <Tooltip
            cursor={{ fill: 'var(--surface-hover)', radius: 4 }}
            content={({ active, payload }) => {
              const p = active && payload?.[0]?.payload ? (payload[0].payload as ColRow) : null;
              if (!p) return null;
              return (
                <div className="min-w-44 rounded-md border border-line bg-surface-raised px-3 py-2 text-sm shadow-e2">
                  <div className="mb-1 text-fg-tertiary">{p.title ?? p.label}</div>
                  {series.map((s) => (
                    <div key={s.key} className="flex items-center gap-2 text-fg-secondary">
                      <span className="size-2.5 rounded-xs" style={{ background: `var(${s.token})`, opacity: s.dim ? 0.45 : 1 }} aria-hidden />
                      <span className="flex-1">{s.label}</span>
                      <span className="tabular font-semibold text-fg">{valueFormat(p.values[s.key] ?? 0)}</span>
                    </div>
                  ))}
                  {series.map((s) => (p.notes?.[s.key] ? <div key={`n-${s.key}`} className="text-xs text-fg-tertiary">{p.notes[s.key]}</div> : null))}
                </div>
              );
            }}
          />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} radius={[4, 4, 0, 0]} maxBarSize={series.length > 1 ? 22 : 44} isAnimationActive={false} fill={`var(${s.token})`} fillOpacity={s.dim ? 0.4 : 1}>
              {rows.map((r) => <Cell key={r.key} fill={`var(${r.tokens?.[s.key] ?? s.token})`} fillOpacity={s.dim ? 0.4 : 1} />)}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
      {!hideLegend && <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-secondary">
        {series.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs" style={{ background: `var(${s.token})`, opacity: s.dim ? 0.45 : 1 }} aria-hidden />
            {s.label}
          </li>
        ))}
      </ul>}
    </div>
  );
}
