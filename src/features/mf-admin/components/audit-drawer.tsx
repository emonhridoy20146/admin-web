'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Eye, EyeOff, TriangleAlert } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatDateTime } from '@/shared/lib/format';
import { DescList } from '@/shared/ui/page';
import { Drawer } from '@/shared/ui/overlay';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { useMfCan } from '@/shared/auth/mf-session';
import { actorName, changeRows, describeAction, entityHref, entityLabel, entityTitle, fieldLabel, formatValue, maskText, sanitizeDeep, type Lookup, type MfAuditRow } from '../model/audit';
import { ActionCell, ActorCell, entityIcon } from './audit-bits';

/** The "what changed" table: field in words, before (red, struck) → after (green). Unchanged fields wait behind a button. */
function ChangeTable({ row, look }: { row: MfAuditRow; look: Lookup }) {
  const { t } = useTranslation('mf-admin');
  const [same, setSame] = useState(false);
  const all = changeRows(row.before, row.after);
  const changed = all.filter((c) => c.kind !== 'same');
  const unchanged = all.filter((c) => c.kind === 'same');
  const shown = same ? [...changed, ...unchanged] : changed;
  if (!all.length) return <p className="text-sm text-fg-tertiary">{t('audit.detail.noChanges')}</p>;
  return (
    <div className="space-y-2">
      {shown.length ? (
        <div className="overflow-hidden rounded-md border border-line">
          <table className="w-full table-fixed text-sm" data-testid="audit-changes">
            <thead className="bg-surface-subtle text-xs text-fg-secondary">
              <tr>
                <th scope="col" className="w-[30%] px-3 py-2 text-start font-medium">{t('audit.detail.field')}</th>
                <th scope="col" className="px-3 py-2 text-start font-medium">{t('audit.detail.before')}</th>
                <th scope="col" className="px-3 py-2 text-start font-medium">{t('audit.detail.after')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const key = c.path.at(-1)!;
                const isSame = c.kind === 'same';
                return (
                  <tr key={c.path.join('\u0001')} className={cn('border-t border-line align-top', isSame && 'text-fg-tertiary')}>
                    <th scope="row" className="px-3 py-2 text-start font-medium break-words">
                      {fieldLabel(c.path, look)}
                      {!isSame ? <span className="sr-only"> ({t(`audit.kind.${c.kind}`)})</span> : null}
                    </th>
                    <td className={cn('px-3 py-2 break-words', !isSame && c.kind !== 'added' && 'bg-danger-bg/60 text-danger line-through decoration-danger/60')} data-testid="audit-before">{formatValue(key, c.before, look)}</td>
                    <td className={cn('px-3 py-2 break-words', !isSame && c.kind !== 'removed' && 'bg-success-bg/60 font-medium text-success')} data-testid="audit-after">{formatValue(key, c.after, look)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-fg-tertiary">{t('audit.detail.noChanges')}</p>
      )}
      {unchanged.length ? (
        <Button variant="ghost" size="sm" onClick={() => setSame((s) => !s)} aria-expanded={same}>
          {same ? t('audit.detail.hideSame') : t('audit.detail.showSame', { n: unchanged.length })}
        </Button>
      ) : null}
    </div>
  );
}

/** The server's original before/after, for people who hold `mf.audit.view` only, closed by default and masked even when open. */
function RawData({ row }: { row: MfAuditRow }) {
  const { t } = useTranslation('mf-admin');
  const allowed = useMfCan('mf.audit.view');
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [row.id]);
  if (!allowed) return null;
  return (
    <section>
      <Button variant="ghost" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="audit-raw-toggle">
        {open ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        {open ? t('audit.detail.rawHide') : t('audit.detail.raw')}
      </Button>
      {open ? (
        <div className="mt-2 space-y-2">
          <p className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-bg px-3 py-2 text-sm text-warning"><TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{t('audit.detail.rawWarn')}</p>
          <pre className="max-h-72 overflow-auto rounded-md border border-line bg-surface-subtle p-3 text-xs whitespace-pre-wrap break-all" data-testid="audit-raw">{JSON.stringify(sanitizeDeep({ action: row.action, entity: row.entity, before: row.before ?? null, after: row.after ?? null }), null, 2)}</pre>
        </div>
      ) : null}
    </section>
  );
}

export function AuditDrawer({ row, open, onClose, look, locale }: { row: MfAuditRow | null; open: boolean; onClose: () => void; look: Lookup; locale: 'bn' | 'en' }) {
  const { t } = useTranslation('mf-admin');
  const canCustomer = useMfCan('mf.customer.view');
  const canLoan = useMfCan('mf.loan.view');
  const href = row ? entityHref(row.entity, row.entityId) : null;
  const linked = href && (row?.entity === 'customer' ? canCustomer : canLoan);
  const name = row ? entityTitle(row) : '';
  const Icon = row ? entityIcon(row.entity) : null;
  return (
    <Drawer
      open={open}
      onOpenChange={(o) => !o && onClose()}
      width={560}
      title={row ? describeAction(row.action, row.entity, look) : t('audit.detail.title')}
      subtitle={row ? `${formatDateTime(row.at)} · ${actorName(row.actor, locale) || look('audit.system')}` : undefined}
    >
      {!row ? (
        <p className="text-sm text-fg-secondary">{t('audit.detail.notFound')}</p>
      ) : (
        <div className="space-y-6" data-testid="audit-drawer">
          <ActionCell row={row} look={look} size="lg" />
          {row.reason ? (
            <blockquote className="rounded-md border-s-4 border-primary bg-primary-subtle/50 px-4 py-3 text-sm text-fg" data-testid="audit-reason">{maskText(row.reason)}</blockquote>
          ) : (
            <p className="text-sm text-fg-tertiary">{t('audit.noReason')}</p>
          )}
          <section>
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-fg-tertiary">{t('audit.detail.changes')}</h3>
            <ChangeTable key={row.id} row={row} look={look} />
          </section>
          <section>
            <h3 className="mb-3 text-xs font-semibold tracking-wide text-fg-tertiary">{t('audit.detail.summary')}</h3>
            <DescList
              items={[
                { label: t('audit.detail.who'), value: <ActorCell row={row} look={look} locale={locale} />, full: true },
                { label: t('audit.detail.when'), value: formatDateTime(row.at) },
                {
                  label: t('audit.detail.target'),
                  full: true,
                  value: (
                    <span className="flex flex-wrap items-center gap-2">
                      {Icon ? <Icon className="size-4 text-fg-tertiary" aria-hidden /> : null}
                      <span>{[entityLabel(row.entity, look), name].filter(Boolean).join(' · ')}</span>
                      {linked ? <Link href={href} className="inline-flex min-h-6 items-center gap-1 text-primary hover:underline [@media(pointer:coarse)]:min-h-11"><ExternalLink className="size-3.5" aria-hidden />{t('audit.detail.open')}</Link> : null}
                    </span>
                  ),
                },
                ...(row.ip ? [{ label: t('audit.detail.ip'), value: <Badge tone="neutral" icon={false} className="font-mono">{row.ip}</Badge> }] : []),
              ]}
            />
          </section>
          <RawData row={row} />
        </div>
      )}
    </Drawer>
  );
}
