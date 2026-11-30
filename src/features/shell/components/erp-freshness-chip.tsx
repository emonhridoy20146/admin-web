'use client';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { create } from 'zustand';
import { Building2, CloudDownload, RefreshCw, Webhook, WebhookOff } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useBranchId, useUi } from '@/shared/lib/ui-store';
import { formatNumber, formatRelative, formatTime, pickText } from '@/shared/lib/format';
import { toneClass, toneIcon } from '@/shared/ui/status';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/primitives';
import { useBranches, useErpSync, useErpSyncStatus, type ErpSyncScope, type ErpSyncSummary } from '../api/queries';
import { freshnessLevel, lagSecAt, pendingTotal, type FreshnessLevel } from '../model/erp-freshness';
import { syncProblems } from './erp-sync-button';

const TONE = { ok: 'success', warn: 'warning', danger: 'danger' } as const;
const DOT: Record<FreshnessLevel, string> = { ok: 'bg-success', warn: 'bg-warning', danger: 'bg-danger' };
const WORD: Record<FreshnessLevel, string> = { ok: 'erp.fresh', warn: 'erp.stale', danger: 'erp.down' };

/** Panel open state + a sync asked for from elsewhere in the shell (the branch switcher's "this branch"). */
interface PanelState {
  open: boolean;
  request: { scope: ErpSyncScope; nonce: number } | null;
  setOpen: (open: boolean) => void;
  requestSync: (scope: ErpSyncScope) => void;
}
export const useErpPanel = create<PanelState>((set) => ({
  open: false,
  request: null,
  setOpen: (open) => set({ open }),
  requestSync: (scope) => set({ open: true, request: { scope, nonce: Date.now() } }),
}));

/** Re-renders every `ms` so "2 minutes ago" keeps ageing between status polls. */
function useTick(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Success toast of a finished sync (errors stay inline in the panel, FR-W-011). */
export function syncToast(r: ErpSyncSummary, t: (key: string, opts?: Record<string, unknown>) => string) {
  const problems = syncProblems(r, t);
  const n = r.customers + r.changes;
  const text = n > 0 ? t('erp.syncDone', { n: formatNumber(n) }) : t('erp.syncUpToDate');
  if (r.partial) toast.message(t('erp.syncMore'), problems ? { description: problems } : undefined);
  else if (problems) toast.warning(text, { description: problems });
  else toast.success(text);
}

/**
 * FR-W-077 header ERP freshness chip (contract 1.56.0, `erp.sync` only): "ERP sync: 2 minutes ago" coloured by lag,
 * with the webhook on/off. Its panel shows the last webhook, what is pending, recent errors and the sync buttons
 * (every branch; the selected branch). Replaces the separate "Sync" button and ERP dot for these users (ADR-W34).
 */
export function ErpFreshnessChip() {
  const { t } = useTranslation();
  useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const status = useErpSyncStatus();
  const sync = useErpSync();
  const branchId = useBranchId();
  const { data: branches } = useBranches();
  const { open, setOpen, request } = useErpPanel();
  const [progress, setProgress] = useState(0);
  const [lastScope, setLastScope] = useState<ErpSyncScope>({});
  const now = useTick(30_000);

  const run = (scope: ErpSyncScope) => {
    if (sync.isPending) return;
    setProgress(0);
    setLastScope(scope);
    sync.mutate({ scope, onProgress: setProgress }, { onSuccess: (r) => syncToast(r, t) });
  };

  // a sync asked for from the branch switcher
  useEffect(() => {
    if (request) run(request.scope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.nonce]);

  const s = status.data;
  const lag = s ? lagSecAt(s, now) : -1;
  const level: FreshnessLevel = freshnessLevel(lag);
  const when = s?.lastSyncAt ? formatRelative(s.lastSyncAt, { now: new Date(now) }) : t('erp.never');
  const label = t('erp.chip', { time: when });
  const webhookOn = !!s?.webhookEnabled;
  const branch = branchId ? branches?.find((b) => b.id === branchId) : undefined;
  const LevelIcon = toneIcon[TONE[level]];
  const errors = (s?.errors ?? []).slice(0, 3);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="erp-chip"
          data-level={s ? level : 'loading'}
          aria-label={`${label}. ${t(WORD[level])}. ${webhookOn ? t('erp.webhookOn') : t('erp.webhookOff')}`}
          aria-busy={sync.isPending}
          className={cn(
            'inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-sm px-2 text-sm font-medium transition-opacity hover:opacity-85 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11',
            s ? toneClass[TONE[level]] : 'bg-surface-hover text-fg-secondary',
          )}
        >
          {sync.isPending ? (
            <RefreshCw className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
          ) : (
            <span className={cn('inline-flex size-2 rounded-full', s ? DOT[level] : 'bg-fg-disabled')} aria-hidden />
          )}
          <span className="tabular hidden whitespace-nowrap lg:inline">{label}</span>
          {s && (webhookOn ? <Webhook className="size-3.5 max-[359px]:hidden" aria-hidden /> : <WebhookOff className="size-3.5 opacity-70 max-[359px]:hidden" aria-hidden />)}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-4" aria-label={t('erp.panelTitle')}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-fg">{t('erp.panelTitle')}</h2>
          {s && (
            <span className={cn('inline-flex h-[22px] items-center gap-1 rounded-xs px-1.5 text-xs font-medium', toneClass[TONE[level]])}>
              <LevelIcon className="size-3" aria-hidden />
              {t(WORD[level])}
            </span>
          )}
        </div>
        {status.error ? <ErrorBanner error={status.error} onRetry={() => status.refetch()} className="mt-3" /> : null}
        {s && (
          <dl className="mt-3 space-y-1.5 text-sm" data-testid="erp-panel-facts">
            <Fact k={t('erp.lastSyncLabel')} v={s.lastSyncAt ? `${formatRelative(s.lastSyncAt, { now: new Date(now) })} · ${formatTime(s.lastSyncAt)}` : t('erp.never')} />
            <Fact
              k={t('erp.webhook')}
              v={
                <span className={cn('inline-flex items-center gap-1', webhookOn ? 'text-success' : 'text-fg-secondary')}>
                  {webhookOn ? <Webhook className="size-3.5" aria-hidden /> : <WebhookOff className="size-3.5" aria-hidden />}
                  {webhookOn ? t('erp.webhookOn') : t('erp.webhookOff')}
                </span>
              }
            />
            <Fact k={t('erp.lastWebhook')} v={s.lastWebhookAt ? formatRelative(s.lastWebhookAt, { now: new Date(now) }) : t('erp.never')} />
            <Fact
              k={t('erp.pendingLabel')}
              v={
                pendingTotal(s.pending) === 0
                  ? t('erp.pendingNone')
                  : [
                      s.pending?.refreshes ? t('erp.pendingRefreshes', { n: formatNumber(s.pending.refreshes) }) : null,
                      s.pending?.syncRequests ? t('erp.pendingRuns', { n: formatNumber(s.pending.syncRequests) }) : null,
                      s.pending?.resumingBranches ? t('erp.pendingBranches', { n: formatNumber(s.pending.resumingBranches) }) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
              }
            />
          </dl>
        )}
        {errors.length > 0 && (
          <section className="mt-3" aria-labelledby="erp-errors-h">
            <h3 id="erp-errors-h" className="text-sm font-semibold text-danger">{t('erp.errorsTitle')}</h3>
            <ul className="mt-1 space-y-1 text-sm" data-testid="erp-errors">
              {errors.map((e, i) => (
                <li key={`${e.scope}-${e.at}-${i}`} className="rounded-xs bg-danger-bg px-2 py-1 text-fg">
                  <span className="font-mono text-xs text-fg-secondary">{e.scope}</span> {e.message}
                  <span className="block text-xs text-fg-tertiary">
                    {e.at ? formatRelative(e.at, { now: new Date(now) }) : ''}
                    {(e.consecutiveFailures ?? 0) > 1 ? ` · ${t('erp.errorRepeats', { n: formatNumber(e.consecutiveFailures!) })}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="mt-4 space-y-2">
          <Button variant="primary" size="lg" className="w-full" onClick={() => run({})} loading={sync.isPending && !('branchId' in lastScope)} disabled={sync.isPending} aria-label={t('erp.syncAria')}>
            <CloudDownload className="size-4" aria-hidden />
            {t('erp.syncNow')}
          </Button>
          {branchId && (
            <Button variant="secondary" className="w-full [@media(pointer:coarse)]:h-11" onClick={() => run({ branchId })} loading={sync.isPending && 'branchId' in lastScope} disabled={sync.isPending}>
              <Building2 className="size-4" aria-hidden />
              <span className="truncate">{branch ? t('erp.syncBranchNamed', { name: pickText(branch.name) }) : t('erp.syncBranch')}</span>
            </Button>
          )}
          <p className="sr-only" role="status" aria-live="polite">
            {sync.isPending ? t('erp.syncProgress', { n: formatNumber(progress) }) : ''}
          </p>
          {sync.error && !sync.isPending ? (
            <div>
              <p className="mb-1 text-sm font-semibold text-fg">{t('erp.syncFailed')}</p>
              <ErrorBanner error={sync.error} onRetry={() => run(lastScope)} />
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const Fact = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-4">
    <dt className="text-fg-tertiary">{k}</dt>
    <dd className="tabular text-end text-fg">{v}</dd>
  </div>
);
