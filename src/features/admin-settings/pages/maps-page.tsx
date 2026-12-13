'use client';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CircleCheck, CircleX, KeyRound, Loader2, Map as MapIcon, TriangleAlert } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { useCan } from '@/shared/auth/session';
import { PageHeader } from '@/shared/ui/page';
import { Card } from '@/shared/ui/card';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { Field, Input, Select } from '@/shared/ui/form';
import { Switch } from '@/shared/ui/primitives';
import { Button } from '@/shared/ui/button';
import { Badge } from '@/shared/ui/badge';
import { StagedBar } from '@/shared/ui/staged-bar';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { MapView } from '@/shared/map/map-view';
import { DEFAULT_VIEW } from '@/shared/map/geo';
import { useSaveSettings, useSettings } from '../api/settings';
import { useMapConfigOf, useRefreshMaps, useTestMapKey } from '../api/maps';
import { changeSummary, CLIENTS, KEYED, mapChanges, PROVIDERS, providerHosts, savedKeys, toMapDraft, validateMapDraft, type ClientChoice, type MapClient, type MapDraft, type MapProviderId } from '../model/maps';

/**
 * Settings → Maps (FR-SET-005, contract 1.95.0): which map service this panel and the staff app use, their keys
 * (sensitive: a saved key is never shown, only "saved"), offline areas for the app, and a preview of what the panel
 * draws now. OpenStreetMap needs no key and is always the backup. Saved through PATCH /settings with a reason, like
 * every setting (the server audits it, key values masked).
 */
export function MapsSettingsPage() {
  const { t } = useTranslation('admin-settings');
  const canManage = useCan('settings.manage');
  const settings = useSettings();
  const save = useSaveSettings();
  const refresh = useRefreshMaps();
  const [draft, setDraft] = useState<MapDraft | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (settings.data && !draft) setDraft(toMapDraft(settings.data));
  }, [settings.data, draft]);
  const saved = useMemo(() => savedKeys(settings.data), [settings.data]);
  const changes = useMemo(() => (draft ? mapChanges(draft, settings.data) : {}), [draft, settings.data]);
  const issues = useMemo(() => (draft ? validateMapDraft(draft) : []), [draft]);
  const dirty = Object.keys(changes).length > 0;

  if (settings.isError) return <><PageHeader title={t('maps.title')} /><ErrorBanner error={settings.error} onRetry={() => void settings.refetch()} /></>;
  if (!draft) return <><PageHeader title={t('maps.title')} /><Skeleton className="h-96 w-full rounded-md" /></>;

  const set = (f: (d: MapDraft) => MapDraft) => setDraft((d) => (d ? f(d) : d));
  const setClient = (c: MapClient, patch: Partial<ClientChoice>) => set((d) => ({ ...d, providers: { ...d.providers, [c]: { ...d.providers[c], ...patch } } }));
  const issueAt = (at: string) => issues.find((i) => i.at === at);

  return (
    <>
      <PageHeader title={t('maps.title')} crumbs={[{ label: t('title'), href: '/admin/settings/' }, { label: t('maps.title') }]}>
        {t('maps.subtitle')}
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {CLIENTS.map((c) => (
            <ClientCard key={c} client={c} choice={draft.providers[c]} saved={saved} onChange={(p) => setClient(c, p)} urlIssue={issueAt(`${c}.url`)?.code} zoomIssue={!!issueAt(`${c}.zoom`)} disabled={!canManage} />
          ))}
          <KeysCard draft={draft} saved={saved} set={set} issueOf={(p) => issueAt(`key.${p}`)?.code} disabled={!canManage} />
          <GeocodeCard draft={draft} set={set} disabled={!canManage} hasKey={saved.has('barikoi')} />
          <OfflineCard draft={draft} set={set} bad={!!issueAt('offline')} disabled={!canManage} />
        </div>
        <Preview />
      </div>

      <StagedBar
        label={dirty ? t('maps.unsaved') : null}
        discardLabel={t('discard')}
        saveLabel={t('maps.save')}
        onDiscard={() => setDraft(toMapDraft(settings.data))}
        onSave={() => (issues.length ? toast.error(t('maps.fixFirst')) : setConfirm(true))}
      />
      <ReasonDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('maps.confirmTitle')}
        confirmLabel={t('maps.save')}
        minLength={5}
        description={
          <ul className="list-disc space-y-1 ps-5 text-sm" data-testid="maps-change-list">
            {changeSummary(changes, draft).map((x, i) => (
              <li key={i}>
                {x.kind === 'provider'
                  ? t('maps.change.provider', { client: t(`maps.client.${x.client}`), provider: t(`maps.provider.${x.provider}`) })
                  : x.kind === 'keyNew'
                    ? t('maps.change.keyNew', { provider: t(`maps.provider.${x.provider}`) })
                    : x.kind === 'keyRemoved'
                      ? t('maps.change.keyRemoved', { provider: t(`maps.provider.${x.provider}`) })
                      : x.kind === 'geocodeOn' || x.kind === 'geocodeOff'
                        ? t(`maps.change.${x.kind}`)
                        : t('maps.change.offline')}
              </li>
            ))}
          </ul>
        }
        onSubmit={async (v) => {
          await save.mutateAsync({ changes, reason: v.reason });
          toast.success(t('maps.saved'));
          refresh();
          setDraft(null);
          setConfirm(false);
        }}
      />
    </>
  );
}

function ClientCard({ client, choice, saved, onChange, urlIssue, zoomIssue, disabled }: { client: MapClient; choice: ClientChoice; saved: Set<string>; onChange: (p: Partial<ClientChoice>) => void; urlIssue?: string; zoomIssue: boolean; disabled: boolean }) {
  const { t } = useTranslation('admin-settings');
  const live = useMapConfigOf(client === 'admin' ? 'web' : 'app');
  const hosts = providerHosts(choice);
  const needsKey = choice.provider !== 'osm' && (choice.provider !== 'custom' || !!choice.url?.includes('{key}'));
  const zoom = (v: string) => (v === '' ? undefined : Math.max(0, Math.min(22, Math.round(Number(v)))));
  return (
    <Card className="p-5" data-testid={`maps-client-${client}`}>
      <h2 className="text-md font-semibold text-fg">{t(`maps.client.${client}`)}</h2>
      <p className="mt-1 text-sm text-fg-secondary">{t(`maps.clientHelp.${client}`)}</p>
      <div className="mt-4 space-y-4">
        <Field label={t('maps.providerLabel')}>
          {(id, d) => (
            <Select id={id} aria-describedby={d} value={choice.provider} disabled={disabled} onChange={(e) => onChange({ provider: e.target.value as MapProviderId, ...(e.target.value === 'osm' ? { url: undefined } : {}) })}>
              {PROVIDERS.map((p) => (
                <option key={p} value={p}>{t(`maps.provider.${p}`)}</option>
              ))}
            </Select>
          )}
        </Field>
        {choice.provider === 'custom' && (
          <Field label={t('maps.url')} help={t('maps.urlHelp')} error={urlIssue ? t(`maps.issue.${urlIssue}`) : undefined} required>
            {(id, d) => <Input id={id} aria-describedby={d} inputMode="url" spellCheck={false} value={choice.url ?? ''} disabled={disabled} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://tiles.example.com/{z}/{x}/{y}.png?key={key}" />}
          </Field>
        )}
        {needsKey && !saved.has(choice.provider) && (
          <p className="flex items-start gap-1.5 text-sm text-warning" data-testid="maps-needs-key">
            <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('maps.needsKey', { provider: t(`maps.provider.${choice.provider}`) })}
          </p>
        )}
        {hosts.length > 0 && (
          <p className="text-sm text-fg-secondary" data-testid="maps-hosts">
            {t('maps.hostsNote')} <span className="font-mono text-xs text-fg">{hosts.join(' ')}</span>
          </p>
        )}
        <details className="rounded-md border border-line px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-fg-secondary">{t('maps.advanced')}</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_6rem_6rem]">
            <Field label={t('maps.attribution')}>{(id) => <Input id={id} value={choice.attribution ?? ''} disabled={disabled} onChange={(e) => onChange({ attribution: e.target.value })} />}</Field>
            <Field label={t('maps.minZoom')} error={zoomIssue ? t('maps.issue.zoomOrder') : undefined}>{(id) => <Input id={id} type="number" min={0} max={22} value={choice.minZoom ?? ''} disabled={disabled} onChange={(e) => onChange({ minZoom: zoom(e.target.value) })} />}</Field>
            <Field label={t('maps.maxZoom')}>{(id) => <Input id={id} type="number" min={1} max={22} value={choice.maxZoom ?? ''} disabled={disabled} onChange={(e) => onChange({ maxZoom: zoom(e.target.value) })} />}</Field>
          </div>
        </details>
        <NowInUse q={live} />
      </div>
    </Card>
  );
}

/** What the client draws now, from the server: the chosen map, or OpenStreetMap and why. */
function NowInUse({ q }: { q: ReturnType<typeof useMapConfigOf> }) {
  const { t } = useTranslation('admin-settings');
  if (q.isPending) return <Skeleton className="h-5 w-64" />;
  if (q.isError) return <p className="text-sm text-fg-tertiary" data-testid="maps-now">{t('maps.nowUnknown')}</p>;
  const c = q.data;
  const fellBack = c.provider !== c.configuredProvider || !!c.problem;
  return (
    <p className={cn('flex items-start gap-1.5 text-sm', fellBack ? 'text-warning' : 'text-fg-secondary')} data-testid="maps-now" data-provider={c.provider}>
      {fellBack ? <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />}
      <span>
        {t('maps.nowDrawing', { provider: t(`maps.provider.${c.provider}`) })}
        {c.problem ? ` ${t(`maps.problem.${c.problem}`, { provider: t(`maps.provider.${c.configuredProvider}`) })}` : ''}
      </span>
    </p>
  );
}

function KeysCard({ draft, saved, set, issueOf, disabled }: { draft: MapDraft; saved: Set<string>; set: (f: (d: MapDraft) => MapDraft) => void; issueOf: (p: string) => string | undefined; disabled: boolean }) {
  const { t } = useTranslation('admin-settings');
  return (
    <Card className="p-5" data-testid="maps-keys">
      <h2 className="text-md font-semibold text-fg">{t('maps.keysTitle')}</h2>
      <p className="mt-1 text-sm text-fg-secondary">{t('maps.keysHelp')}</p>
      <ul className="mt-4 divide-y divide-line">
        {KEYED.map((p) => {
          const removing = draft.removeKeys.includes(p);
          const has = saved.has(p) && !removing;
          return (
            <li key={p} className="py-3" data-testid={`maps-key-${p}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-fg">{t(`maps.provider.${p}`)}</span>
                {has ? <Badge tone="success" icon={CircleCheck}>{t('maps.keySaved')}</Badge> : <Badge tone="neutral" icon={false}>{removing ? t('maps.keyWillRemove') : t('maps.noKey')}</Badge>}
              </div>
              <div className="mt-2 flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1 basis-56">
                  <Field label={has ? t('maps.replaceKey') : t('maps.newKey')} help={t(`maps.keyFormat.${p}`)} error={issueOf(p) ? t('maps.issue.keyShape') : undefined}>
                    {(id, d) => (
                      <Input id={id} aria-describedby={d} type="password" autoComplete="off" spellCheck={false} value={draft.newKeys[p] ?? ''} disabled={disabled}
                        onChange={(e) => set((x) => ({ ...x, newKeys: { ...x.newKeys, [p]: e.target.value }, removeKeys: x.removeKeys.filter((r) => r !== p) }))} />
                    )}
                  </Field>
                </div>
                <TestKey provider={p} keyValue={draft.newKeys[p]} url={draft.providers.admin.provider === p ? draft.providers.admin.url : draft.providers.app.provider === p ? draft.providers.app.url : undefined} enabled={!disabled && (has || !!draft.newKeys[p])} />
                {saved.has(p) && !removing && (
                  <Button variant="ghost" size="sm" className="mt-6" disabled={disabled} onClick={() => set((x) => ({ ...x, removeKeys: [...x.removeKeys, p], newKeys: { ...x.newKeys, [p]: '' } }))}>
                    {t('maps.removeKey')}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Tests the key typed (or the saved one) on the server; the answer in words. */
function TestKey({ provider, keyValue, url, enabled }: { provider: Exclude<MapProviderId, 'osm'>; keyValue?: string; url?: string; enabled: boolean }) {
  const { t } = useTranslation('admin-settings');
  const test = useTestMapKey();
  const r = test.data;
  return (
    <div className="mt-6 flex min-h-9 flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" disabled={!enabled || test.isPending} onClick={() => test.mutate({ provider, ...(keyValue?.trim() ? { key: keyValue.trim() } : {}), ...(url ? { url } : {}) })}>
        {test.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {t('maps.testKey')}
      </Button>
      <span role="status" className="text-sm" data-testid={`maps-test-${provider}`}>
        {test.isError ? (
          <span className="text-danger">{t('maps.testFailed')}</span>
        ) : r ? (
          <span className={cn('inline-flex items-center gap-1', r.ok ? 'text-success' : 'text-danger')}>
            {r.ok ? <CircleCheck className="size-4" aria-hidden /> : <CircleX className="size-4" aria-hidden />}
            {t(`maps.test.${r.message}`)}
          </span>
        ) : null}
      </span>
    </div>
  );
}

/** 1.97.0 (FR-SET-006): address suggestions at a pin through Barikoi; off without a Barikoi key whatever the switch says. */
function GeocodeCard({ draft, set, disabled, hasKey }: { draft: MapDraft; set: (f: (d: MapDraft) => MapDraft) => void; disabled: boolean; hasKey: boolean }) {
  const { t } = useTranslation('admin-settings');
  return (
    <Card className="p-5" data-testid="maps-geocode">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-md font-semibold text-fg">{t('maps.geocodeTitle')}</h2>
          <p className="mt-1 text-sm text-fg-secondary">{t('maps.geocodeHelp')}</p>
          {!hasKey && <p className="mt-1 text-sm text-warning" data-testid="maps-geocode-nokey">{t('maps.geocodeNoKey')}</p>}
        </div>
        <Switch checked={draft.reverseGeocode} disabled={disabled} onCheckedChange={(v) => set((d) => ({ ...d, reverseGeocode: v }))} aria-label={t('maps.geocodeTitle')} />
      </div>
    </Card>
  );
}

function OfflineCard({ draft, set, bad, disabled }: { draft: MapDraft; set: (f: (d: MapDraft) => MapDraft) => void; bad: boolean; disabled: boolean }) {
  const { t } = useTranslation('admin-settings');
  const o = draft.offline;
  const put = (p: Partial<typeof o>) => set((d) => ({ ...d, offline: { ...d.offline, ...p } }));
  return (
    <Card className="p-5" data-testid="maps-offline">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-md font-semibold text-fg">{t('maps.offlineTitle')}</h2>
          <p className="mt-1 text-sm text-fg-secondary">{t('maps.offlineHelp')}</p>
        </div>
        <Switch checked={o.allowed} disabled={disabled} onCheckedChange={(v) => put({ allowed: v })} aria-label={t('maps.offlineTitle')} />
      </div>
      {o.allowed && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label={t('maps.offlineArea')} error={bad ? t('maps.issue.offlineRange') : undefined}>{(id) => <Input id={id} type="number" min={1} max={5000} value={o.maxAreaKm2} disabled={disabled} onChange={(e) => put({ maxAreaKm2: Math.round(Number(e.target.value)) })} />}</Field>
          <Field label={t('maps.offlineZoom')}>{(id) => <Input id={id} type="number" min={10} max={18} value={o.maxZoom} disabled={disabled} onChange={(e) => put({ maxZoom: Math.round(Number(e.target.value)) })} />}</Field>
        </div>
      )}
    </Card>
  );
}

/** The panel's own map as it is drawn now (saved choice, with the fallback and its notice). */
function Preview() {
  const { t } = useTranslation('admin-settings');
  return (
    <Card className="flex flex-col p-5 xl:sticky xl:top-4 xl:self-start" data-testid="maps-preview">
      <h2 className="flex items-center gap-1.5 text-md font-semibold text-fg">
        <MapIcon className="size-4 text-fg-tertiary" aria-hidden />
        {t('maps.previewTitle')}
      </h2>
      <p className="mt-1 text-sm text-fg-secondary">{t('maps.previewHelp')}</p>
      <div className="mt-3 h-[44dvh] min-h-64 sm:h-[420px]">
        <MapView label={t('maps.previewTitle')} center={DEFAULT_VIEW.center} zoom={13} />
      </div>
    </Card>
  );
}
