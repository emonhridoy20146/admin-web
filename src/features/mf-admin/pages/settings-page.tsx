'use client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MfPage } from '@/features/mf-session';
import { PageHeader } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Input, Textarea } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { ReasonDialog } from '@/shared/ui/reason-dialog';
import { Switch } from '@/shared/ui/primitives';
import { useSaveSettings, useSettings } from '../api/hooks';

type V = unknown;
/** What the admin typed → the value the server validates (it is the authority; this only picks the input kind). */
export const toInput = (v: V): string => (Array.isArray(v) ? v.join(', ') : v !== null && typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v ?? ''));
export function fromInput(original: V, text: string): V {
  if (Array.isArray(original)) return text.split(',').map((s) => s.trim()).filter(Boolean);
  if (typeof original === 'number') return Number(text);
  if (original !== null && typeof original === 'object') return JSON.parse(text);
  return text;
}
export const group = (key: string): string => key.split('.').slice(0, 2).join('.');

export function SettingsPage() {
  return <MfPage permission="mf.settings.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const q = useSettings();
  const save = useSaveSettings();
  const [draft, setDraft] = useState<Record<string, V>>({});
  const [confirm, setConfirm] = useState(false);
  const values = useMemo(() => q.data?.values ?? {}, [q.data?.values]);
  const groups = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const k of Object.keys(values).sort()) m.set(group(k), [...(m.get(group(k)) ?? []), k]);
    return [...m.entries()];
  }, [values]);
  const changed = Object.keys(draft).filter((k) => JSON.stringify(draft[k]) !== JSON.stringify(values[k]));
  const set = (k: string, v: V) => setDraft((d) => ({ ...d, [k]: v }));
  return (
    <>
      <PageHeader title={t('settings.title')} actions={<Button disabled={!changed.length} onClick={() => setConfirm(true)}>{t('settings.save', { count: changed.length })}</Button>}>
        <span>{t('settings.subtitle')}</span>
      </PageHeader>
      {q.error ? <ErrorBanner error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.isLoading ? <Skeleton className="h-64 w-full" /> : groups.map(([g, keys]) => (
        <section key={g} className="mb-4 rounded-md border border-line bg-surface shadow-e1">
          <h2 className="border-b border-line px-4 py-2 font-mono text-sm font-semibold">{g}</h2>
          <div className="divide-y divide-line">
            {keys.map((k) => {
              const cur = k in draft ? draft[k] : values[k];
              return (
                <div key={k} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-start">
                  <label htmlFor={`s-${k}`} className="font-mono text-xs text-fg-secondary">{k}</label>
                  {typeof values[k] === 'boolean' ? (
                    <Switch id={`s-${k}`} checked={cur === true} onCheckedChange={(c) => set(k, c)} />
                  ) : values[k] !== null && typeof values[k] === 'object' && !Array.isArray(values[k]) ? (
                    <Textarea id={`s-${k}`} rows={5} defaultValue={toInput(cur)} onBlur={(e) => { try { set(k, fromInput(values[k], e.target.value)); } catch { /* invalid JSON stays unsaved; the server also validates */ } }} />
                  ) : (
                    <Input id={`s-${k}`} defaultValue={toInput(cur)} inputMode={typeof values[k] === 'number' ? 'numeric' : undefined} onBlur={(e) => set(k, fromInput(values[k], e.target.value))} />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <ReasonDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('settings.confirmTitle')}
        description={<ul className="list-disc pl-5 font-mono text-xs">{changed.map((k) => <li key={k}>{k}: {toInput(values[k])} → {toInput(draft[k])}</li>)}</ul>}
        minLength={3}
        confirmLabel={t('common.save')}
        onSubmit={async (v) => {
          await save.mutateAsync({ version: q.data!.version, body: { values: Object.fromEntries(changed.map((k) => [k, draft[k]])), reason: v.reason } });
          setDraft({});
        }}
      />
    </>
  );
}
