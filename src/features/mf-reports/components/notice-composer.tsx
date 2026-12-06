'use client';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Building2, Globe2, Send, Smartphone, UserCheck, UserCog, Users, type LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatNumber, formatRelative, pickText } from '@/shared/lib/format';
import { todayDhaka } from '@/shared/lib/time';
import { isMockApi } from '@/shared/api/config';
import { useUi } from '@/shared/lib/ui-store';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/overlay';
import { Field, Input, SearchInput, Textarea } from '@/shared/ui/form';
import { Checkbox, Switch } from '@/shared/ui/primitives';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { useAudienceBranches, useAudienceStaff, useSendNotice, type SentNotice } from '../api/notices';
import { AUDIENCE_MODES, AUDIENCE_ROLES, BODY_MAX, emptyForm, PRIORITIES, PRIORITY, resolveRecipients, TITLE_MAX, toCreate, validateForm, type AudienceMode, type NoticeForm } from '../model/notices';
import { PriorityBadge, useAudienceText, useRoleName } from './notice-parts';

const MODE_ICON: Record<AudienceMode, LucideIcon> = { all: Globe2, branch: Building2, role: UserCog, staff: UserCheck };
/** Each priority's selected look: tone border and tint (literal classes so Tailwind sees them). */
const PRIO_SELECTED: Record<string, string> = {
  normal: 'has-[:checked]:border-info has-[:checked]:bg-info-bg',
  important: 'has-[:checked]:border-warning has-[:checked]:bg-warning-bg',
  urgent: 'has-[:checked]:border-danger has-[:checked]:bg-danger-bg',
};
const PRIO_ICON: Record<string, string> = { normal: 'text-info', important: 'text-warning', urgent: 'text-danger' };
const choice = 'relative flex min-h-12 cursor-pointer items-start gap-3 rounded-md border border-line bg-surface px-3 py-2.5 transition-colors hover:bg-surface-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus-ring)] has-[:focus-visible]:outline-solid';

/** FR-MF-185: write a notice, pick who gets it (with a live head-count), see it as the phone shows it, confirm, send. */
export function NoticeComposer({ open, onOpenChange, onSent }: { open: boolean; onOpenChange: (o: boolean) => void; onSent?: (n: SentNotice) => void }) {
  const { t } = useTranslation('mf-reports');
  const { t: tc } = useTranslation();
  const locale = useUi((s) => s.locale);
  useUi((s) => s.bnDigits);
  const staff = useAudienceStaff(open);
  const branches = useAudienceBranches(open);
  const send = useSendNotice();
  const roleName = useRoleName();
  const audienceText = useAudienceText();
  const today = todayDhaka();
  const [v, setV] = useState<NoticeForm>(emptyForm());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [find, setFind] = useState('');

  useEffect(() => {
    if (open) { setV(emptyForm()); setErrors({}); setError(null); setConfirm(false); setFind(''); }
  }, [open]);

  const set = <K extends keyof NoticeForm>(k: K, val: NoticeForm[K]) => setV((s) => ({ ...s, [k]: val }));
  const setAud = (patch: Partial<NoticeForm['audience']>) => setV((s) => ({ ...s, audience: { ...s.audience, ...patch } }));
  const people = useMemo(() => staff.data?.items ?? [], [staff.data]);
  const recipients = useMemo(() => resolveRecipients(people, v.audience), [people, v.audience]);
  const counted = !staff.isLoading && !staff.error;
  const n = recipients.length;
  const toggle = (xs: string[], x: string, on: boolean) => (on ? [...xs, x] : xs.filter((y) => y !== x));
  // Targeting named people needs a field-api that accepts `userIds`; until it does, the real server would send to everyone.
  const modes = AUDIENCE_MODES.filter((m) => m !== 'staff' || isMockApi());
  const findLc = find.trim().toLowerCase();
  const pickable = people.filter((u) => u.active && (!findLc || `${u.name.bn} ${u.name.en} ${u.employeeCode}`.toLowerCase().includes(findLc)));

  const review = () => {
    const e = validateForm(v, n, today);
    setErrors(e);
    if (!Object.keys(e).length) setConfirm(true);
  };
  const err = (k: string) => (errors[k] ? t(errors[k]!) : undefined);

  const submit = async () => {
    setError(null);
    try {
      const sent = await send.mutateAsync(toCreate(v));
      toast.success(t('notices.sent', { n: formatNumber(sent.recipientCount ?? n) }));
      onOpenChange(false);
      onSent?.(sent);
    } catch (x) {
      setError(x);
      setConfirm(false);
    }
  };

  // what the phone shows: the title and message in the viewer's language, falling back to Bangla
  const pTitle = (locale === 'en' && v.titleEn.trim()) || v.titleBn.trim();
  const pBody = (locale === 'en' && v.bodyEn.trim()) || v.bodyBn.trim();
  const audienceWords = audienceText(v.audience.mode === 'staff' ? { userIds: v.audience.userIds } : { branchIds: v.audience.branchIds, roles: v.audience.roles }, v.audience.mode);

  return (
    <>
      <Dialog
        open={open && !confirm}
        onOpenChange={(o) => !send.isPending && onOpenChange(o)}
        wide
        className="sm:max-w-4xl"
        title={t('notices.compose.title')}
        description={t('notices.compose.desc')}
        footer={
          <>
            <Button onClick={() => onOpenChange(false)}>{tc('actions.cancel')}</Button>
            <Button variant="primary" onClick={review} disabled={!counted}>
              <Send className="size-4" aria-hidden />
              {t('notices.compose.next')}
            </Button>
          </>
        }
      >
        <div className="grid gap-6 py-1 lg:grid-cols-[minmax(0,1fr)_280px]">
          <form className="grid min-w-0 gap-5" noValidate onSubmit={(e) => { e.preventDefault(); review(); }}>
            <Field label={t('notices.compose.titleBn')} required error={err('titleBn')} counter={`${formatNumber(v.titleBn.length)}/${formatNumber(TITLE_MAX)}`}>
              {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!errors.titleBn} lang="bn" maxLength={TITLE_MAX} value={v.titleBn} onChange={(e) => set('titleBn', e.target.value)} autoFocus />}
            </Field>
            <Field label={t('notices.compose.bodyBn')} required error={err('bodyBn')} counter={`${formatNumber(v.bodyBn.length)}/${formatNumber(BODY_MAX)}`}>
              {(id, d) => <Textarea id={id} aria-describedby={d} aria-invalid={!!errors.bodyBn} lang="bn" rows={5} maxLength={BODY_MAX} value={v.bodyBn} onChange={(e) => set('bodyBn', e.target.value)} />}
            </Field>
            <details className="rounded-md border border-line bg-surface-subtle px-3 py-2">
              <summary className="min-h-11 cursor-pointer text-sm font-medium text-fg-secondary [&]:flex [&]:items-center">{t('notices.compose.englishToggle')}</summary>
              <div className="grid gap-4 pb-2 pt-2">
                <Field label={t('notices.compose.titleEn')} counter={`${formatNumber(v.titleEn.length)}/${formatNumber(TITLE_MAX)}`}>
                  {(id) => <Input id={id} lang="en" maxLength={TITLE_MAX} value={v.titleEn} onChange={(e) => set('titleEn', e.target.value)} />}
                </Field>
                <Field label={t('notices.compose.bodyEn')} help={t('notices.compose.enHelp')} counter={`${formatNumber(v.bodyEn.length)}/${formatNumber(BODY_MAX)}`}>
                  {(id, d) => <Textarea id={id} aria-describedby={d} lang="en" rows={4} maxLength={BODY_MAX} value={v.bodyEn} onChange={(e) => set('bodyEn', e.target.value)} />}
                </Field>
              </div>
            </details>

            <fieldset>
              <legend className="mb-2 text-base font-medium text-fg">{t('notices.compose.priority')}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {PRIORITIES.map((p) => {
                  const Icon = PRIORITY[p].icon;
                  return (
                    <label key={p} className={cn(choice, PRIO_SELECTED[p])}>
                      <input type="radio" name="notice-priority" value={p} checked={v.priority === p} onChange={() => set('priority', p)} className="sr-only" />
                      <Icon className={cn('mt-0.5 size-5 shrink-0', PRIO_ICON[p])} aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-fg">{t(`notices.priority.${p}`)}</span>
                        <span className="block text-xs text-fg-secondary">{t(`notices.priorityHelp.${p}`)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-2 text-base font-medium text-fg">{t('notices.compose.audience')}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {modes.map((m) => {
                  const Icon = MODE_ICON[m];
                  return (
                    <label key={m} className={cn(choice, 'has-[:checked]:border-primary has-[:checked]:bg-primary-subtle')}>
                      <input type="radio" name="notice-audience" value={m} checked={v.audience.mode === m} onChange={() => setAud({ mode: m })} className="sr-only" />
                      <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-fg">{t(`notices.mode.${m}`)}</span>
                        <span className="block text-xs text-fg-secondary">{t(`notices.modeHelp.${m}`)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>

              {v.audience.mode === 'branch' && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2" role="group" aria-label={t('notices.mode.branch')}>
                  {branches.isLoading ? <Skeleton className="h-11" /> : (branches.data?.items ?? []).map((b) => (
                    <label key={b.id} className={cn(choice, 'items-center has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary-subtle')}>
                      <Checkbox checked={v.audience.branchIds.includes(b.id)} onCheckedChange={(c) => setAud({ branchIds: toggle(v.audience.branchIds, b.id, c === true) })} />
                      <span className="truncate text-sm font-medium" lang={locale}>{pickText(b.name, locale)}</span>
                    </label>
                  ))}
                </div>
              )}
              {v.audience.mode === 'role' && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2" role="group" aria-label={t('notices.mode.role')}>
                  {AUDIENCE_ROLES.map((r) => (
                    <label key={r} className={cn(choice, 'items-center has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary-subtle')}>
                      <Checkbox checked={v.audience.roles.includes(r)} onCheckedChange={(c) => setAud({ roles: toggle(v.audience.roles, r, c === true) })} />
                      <span className="text-sm font-medium">{roleName(r)}</span>
                    </label>
                  ))}
                </div>
              )}
              {v.audience.mode === 'staff' && (
                <div className="mt-3 space-y-2" role="group" aria-label={t('notices.mode.staff')}>
                  <SearchInput value={find} onChange={(e) => setFind(e.target.value)} placeholder={t('notices.compose.findStaff')} aria-label={t('notices.compose.findStaff')} />
                  <ul className="scrollbar-thin max-h-52 divide-y divide-line overflow-y-auto rounded-md border border-line bg-surface">
                    {pickable.map((u) => (
                      <li key={u.id}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-hover">
                          <Checkbox checked={v.audience.userIds.includes(u.id)} onCheckedChange={(c) => setAud({ userIds: toggle(v.audience.userIds, u.id, c === true) })} />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium" lang={locale}>{pickText(u.name, locale)}</span>
                          <span className="text-xs text-fg-tertiary"><span className="font-mono">{u.employeeCode}</span> · {roleName(u.role)}</span>
                        </label>
                      </li>
                    ))}
                    {pickable.length === 0 && <li className="px-3 py-4 text-center text-sm text-fg-tertiary">{t('notices.compose.noMatch')}</li>}
                  </ul>
                </div>
              )}

              <div className="mt-3" role="status" aria-live="polite" data-testid="recipient-count">
                {!counted ? <Skeleton className="h-7 w-48" /> : n > 0 ? (
                  <Badge tone="success" icon={Users} className="h-7 px-2.5 text-sm">{t('notices.compose.willReceive', { n: formatNumber(n) })}</Badge>
                ) : (
                  <Badge tone="danger" icon={Users} className="h-7 px-2.5 text-sm">{t('notices.compose.nobody')}</Badge>
                )}
              </div>
              {errors.audience && <p className="mt-1.5 text-xs text-danger">{err('audience')}</p>}
              {staff.error ? <div className="mt-2"><ErrorBanner error={staff.error} onRetry={() => staff.refetch()} /></div> : null}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-md border border-line px-3 py-2.5">
                <Switch checked={v.requireAck} onCheckedChange={(c) => set('requireAck', c)} aria-describedby="notice-ack-help" className="mt-0.5" />
                <span>
                  <span className="block text-sm font-medium text-fg">{t('notices.compose.requireAck')}</span>
                  <span id="notice-ack-help" className="block text-xs text-fg-secondary">{t('notices.compose.requireAckHelp')}</span>
                </span>
              </label>
              <Field label={t('notices.compose.expiresOn')} help={t('notices.compose.expiresHelp')} error={err('expiresOn')}>
                {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!errors.expiresOn} type="date" min={today} value={v.expiresOn} onChange={(e) => set('expiresOn', e.target.value)} />}
              </Field>
            </div>
            {error ? <ErrorBanner error={error} /> : null}
            <button type="submit" hidden />
          </form>

          <aside className="lg:sticky lg:top-0 lg:self-start" aria-label={t('notices.compose.preview')}>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-fg-secondary"><Smartphone className="size-4" aria-hidden />{t('notices.compose.preview')}</p>
            <PhonePreview title={pTitle} body={pBody} v={v} audience={audienceWords} />
            <p className="mt-2 text-xs text-fg-tertiary">{t('notices.compose.previewHelp')}</p>
          </aside>
        </div>
      </Dialog>

      <Dialog
        open={open && confirm}
        onOpenChange={(o) => { if (!send.isPending && !o) setConfirm(false); }}
        title={t('notices.confirm.title', { n: formatNumber(n) })}
        description={t('notices.confirm.desc')}
        footer={
          <>
            <Button onClick={() => setConfirm(false)} disabled={send.isPending}>{t('notices.confirm.back')}</Button>
            <Button variant="primary" onClick={submit} loading={send.isPending}>
              <Send className="size-4" aria-hidden />
              {t('notices.confirm.send', { n: formatNumber(n) })}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-md border border-line bg-surface p-3">
            <p className="font-semibold text-fg" lang="bn">{v.titleBn.trim()}</p>
            <p className="mt-1 line-clamp-4 whitespace-pre-line text-sm text-fg-secondary" lang="bn">{v.bodyBn.trim()}</p>
          </div>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
            <dt className="text-fg-tertiary">{t('notices.col.audience')}</dt>
            <dd className="font-medium text-fg">{audienceWords}</dd>
            <dt className="text-fg-tertiary">{t('notices.col.priority')}</dt>
            <dd><PriorityBadge priority={v.priority} /></dd>
            <dt className="text-fg-tertiary">{t('notices.expiry')}</dt>
            <dd className="font-medium text-fg">{v.expiresOn ? v.expiresOn : t('notices.noExpiry')}</dd>
          </dl>
          <p className="text-sm text-fg-secondary">{v.requireAck ? t('notices.confirm.mustRead') : t('notices.confirm.info')}</p>
        </div>
      </Dialog>
    </>
  );
}

/** A phone notification card: what the field staff see, with the priority strip and the "I have read it" button. */
function PhonePreview({ title, body, v, audience }: { title: string; body: string; v: NoticeForm; audience: string }) {
  const { t } = useTranslation('mf-reports');
  const p = PRIORITY[v.priority];
  const Icon = p.icon;
  const strip: Record<string, string> = { normal: 'bg-info', important: 'bg-warning', urgent: 'bg-danger' };
  const fg: Record<string, string> = { normal: 'text-info', important: 'text-warning', urgent: 'text-danger' };
  return (
    <div className="mx-auto w-full max-w-[280px] rounded-[28px] border-4 border-line-strong bg-surface-sunken p-2.5 shadow-e2" data-testid="phone-preview">
      <div className="mb-2 flex items-center justify-between px-2 text-[11px] text-fg-tertiary"><span>{t('notices.compose.appName')}</span><span>{formatRelative(new Date().toISOString())}</span></div>
      <div className="relative overflow-hidden rounded-xl border border-line bg-surface p-3 ps-4 shadow-e1">
        <span className={cn('absolute inset-y-0 start-0 w-1.5', strip[v.priority])} aria-hidden />
        <p className={cn('mb-1 flex items-center gap-1 text-xs font-semibold', fg[v.priority])}><Icon className="size-3.5" aria-hidden />{t(`notices.priority.${v.priority}`)}</p>
        <p className={cn('text-sm font-semibold', title ? 'text-fg' : 'text-fg-tertiary')} lang="bn">{title || t('notices.compose.previewTitle')}</p>
        <p className={cn('mt-1 line-clamp-5 whitespace-pre-line text-sm', body ? 'text-fg-secondary' : 'text-fg-tertiary')} lang="bn">{body || t('notices.compose.previewBody')}</p>
        {v.expiresOn ? <p className="mt-2 text-xs text-fg-tertiary">{t('notices.compose.previewExpires', { on: v.expiresOn })}</p> : null}
        {v.requireAck ? <span className="mt-3 flex h-9 items-center justify-center rounded-sm bg-primary text-sm font-medium text-primary-fg" aria-hidden>{t('notices.compose.previewAck')}</span> : null}
      </div>
      <p className="mt-2 px-2 text-[11px] text-fg-tertiary">{audience}</p>
    </div>
  );
}
