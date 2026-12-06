'use client';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/cn';
import { formatDateTime, pickText } from '@/shared/lib/format';
import { useUi } from '@/shared/lib/ui-store';
import { useMfSession } from '@/shared/auth/mf-session';
import { cellText, type Kpi, type Section } from '../model/table';
import { useColLabel } from './report-parts';

export interface PrintMeta {
  title: string;
  /** "label: value" lines under the title: period, branch, staff, grouping */
  filters: { label: string; value: string }[];
  kpis: Kpi[];
  sections: Section[];
  notes: string[];
}

/**
 * The paper version of a report (FR-MF-206): shown only when printing or saving as PDF. A4, the society's name and a logo slot, the
 * report title, the filters that made it, when and by whom it was made, a summary box, every row of every table with the header
 * repeated on each page and the total row at the end, signature boxes, and the page number on every page (a margin box in globals.css).
 * Always dark text on white: the shell switches to the light theme before printing.
 */
export function PrintSheet({ meta }: { meta: PrintMeta }) {
  const { t } = useTranslation('mf-reports');
  const locale = useUi((s) => s.locale);
  const me = useMfSession((s) => s.me);
  const label = useColLabel();
  const [at, setAt] = useState(() => new Date());
  useEffect(() => {
    // the time is taken when the print dialog opens, not when the page loaded
    const before = () => setAt(new Date());
    window.addEventListener('beforeprint', before);
    return () => window.removeEventListener('beforeprint', before);
  }, []);
  const who = me ? pickText(me.name, locale) : '';
  const stamp = formatDateTime(at);
  return (
    <div className="mf-report-sheet hidden text-fg print:block" data-testid="rep-print" data-wide={meta.sections.some((s) => s.columns.length > 7) ? 'true' : 'false'}>
      <header className="mb-3 flex items-center gap-3 border-b-2 border-fg pb-3">
        <div className="grid size-14 shrink-0 place-items-center rounded-sm border border-dashed border-line-strong text-center text-[9px] leading-tight text-fg-tertiary" data-testid="rep-print-logo">{t('rep.print.logo')}</div>
        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug font-semibold">{t('rep.org')}</p>
          <p className="text-[11px] text-fg-secondary">{t('rep.print.dept')}</p>
        </div>
        <div className="text-end text-[11px] leading-snug text-fg-secondary">
          <p>{t('rep.print.madeAt', { time: stamp })}</p>
          <p>{t('rep.print.madeBy', { name: who || '—' })}</p>
        </div>
      </header>

      <h1 className="mb-2 text-xl font-semibold" data-testid="rep-print-title">{meta.title}</h1>
      <dl className="mb-3 grid grid-cols-2 gap-x-6 gap-y-0.5 text-[11px]">
        {meta.filters.map((f) => (
          <div key={f.label} className="flex gap-1.5"><dt className="text-fg-secondary">{f.label}:</dt><dd className="font-medium">{f.value}</dd></div>
        ))}
      </dl>

      {meta.kpis.length ? (
        <div className="mb-4 grid grid-cols-3 gap-px overflow-hidden rounded-sm border border-fg bg-fg" data-testid="rep-print-summary">
          {meta.kpis.map((k) => (
            <div key={k.id} className="bg-surface px-3 py-1.5">
              <p className="text-[10px] text-fg-secondary">{t(`rep.kpi.${k.id}`)}</p>
              <p className="tabular text-sm font-semibold">{cellText(k.kind, k.value)}</p>
            </div>
          ))}
        </div>
      ) : null}

      {meta.sections.map((s) => (
        <section key={s.id} className="mb-4">
          {meta.sections.length > 1 ? <h2 className="mb-1 text-sm font-semibold">{t(`rep.section.${s.id}`)}</h2> : null}
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr>{s.columns.map((c) => <th key={c.id} scope="col" className={cn('border border-fg bg-surface-hover px-1.5 py-1 font-semibold', c.kind === 'text' || c.kind === 'date' ? 'text-start' : 'text-end')}>{label(s.id, c.id)}</th>)}</tr>
            </thead>
            <tbody>
              {s.rows.map((r) => (
                <tr key={r.key}>{s.columns.map((c) => <td key={c.id} className={cn('border border-line-strong px-1.5 py-0.5', c.kind === 'text' || c.kind === 'date' ? 'text-start' : 'tabular text-end')}>{cellText(c.kind, r.cells[c.id] ?? null)}</td>)}</tr>
              ))}
              {!s.rows.length ? <tr><td colSpan={s.columns.length} className="border border-line-strong px-1.5 py-3 text-center text-fg-secondary">{t('rep.empty')}</td></tr> : null}
              {s.totals && s.rows.length ? (
                <tr className="font-semibold">{s.columns.map((c, i) => <td key={c.id} className={cn('border border-fg bg-surface-hover px-1.5 py-1', c.kind === 'text' || c.kind === 'date' ? 'text-start' : 'tabular text-end')}>{i === 0 ? t('rep.total') : cellText(c.kind, s.totals![c.id] ?? null)}</td>)}</tr>
              ) : null}
            </tbody>
          </table>
        </section>
      ))}

      {meta.notes.length ? <ul className="mb-4 list-disc ps-4 text-[10.5px] text-fg-secondary">{meta.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}

      <div className="mf-report-sign mt-10 grid grid-cols-3 gap-8 text-center text-[11px]" data-testid="rep-print-signatures">
        {(['prepared', 'checked', 'approved'] as const).map((k) => (
          <div key={k}>
            <div className="h-14 border-b border-fg" />
            <p className="mt-1 font-medium">{t(`rep.print.sign.${k}`)}</p>
            <p className="text-fg-secondary">{t('rep.print.signDate')}</p>
          </div>
        ))}
      </div>

    </div>
  );
}
