'use client';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Landmark, Lock } from 'lucide-react';
import { ensureMfSession, useMfSession } from '@/shared/auth/mf-session';
import { mfApi, unwrapMf } from '@/shared/api/mf-client';
import { Button } from '@/shared/ui/button';
import { Field, Input } from '@/shared/ui/form';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Skeleton, EmptyState } from '@/shared/ui/feedback';

/**
 * Wraps every Microfinance page: makes sure the MF session exists (silent exchange for a linked Howlader admin), then
 * checks the page's `mf.*` key and sub-flag. Hidden is not secure: the server still answers 403 (handled by the pages).
 */
export function MfPage({ permission, flag, children }: { permission?: string; flag?: string; children: React.ReactNode }) {
  const { t } = useTranslation('mf-session');
  const status = useMfSession((s) => s.status);
  const can = useMfSession((s) => !permission || s.permissions.has(permission));
  const flagOn = useMfSession((s) => !flag || s.flags[flag] === true);
  const mustChange = useMfSession((s) => s.me?.mustChangePassword === true);
  useEffect(() => {
    if (status === 'idle') void ensureMfSession();
  }, [status]);
  if (status === 'idle' || status === 'loading') return <div className="space-y-3 p-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-40 w-full" /></div>;
  if (status === 'notLinked') return <EmptyState icon={Landmark} title={t('notLinked.title')} body={t('notLinked.body')} />;
  if (status !== 'authenticated') return <EmptyState icon={Lock} title={t('signedOut.title')} body={t('signedOut.body')} />;
  if (mustChange) return <ChangePassword />;
  if (!can) return <EmptyState icon={Lock} title={t('forbidden.title')} body={t('forbidden.body')} />;
  if (!flagOn) return <EmptyState icon={Lock} title={t('flagOff.title')} body={t('flagOff.body')} />;
  return <>{children}</>;
}

/** First login with a temporary password: the server refuses everything else until it is changed (PASSWORD_CHANGE_REQUIRED). */
function ChangePassword() {
  const { t } = useTranslation('mf-session');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await unwrapMf(mfApi.POST('/mf/auth/password/change', { body: { current, next } }));
      const s = useMfSession.getState();
      if (s.me) useMfSession.setState({ me: { ...s.me, mustChangePassword: false } });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="mx-auto mt-10 max-w-sm space-y-4" noValidate>
      <h1 className="text-xl font-semibold">{t('password.title')}</h1>
      <p className="text-sm text-fg-secondary">{t('password.body')}</p>
      <Field label={t('password.current')} required>{(id) => <Input id={id} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>
      <Field label={t('password.next')} help={t('password.rule')} required>{(id) => <Input id={id} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
      {error ? <ErrorBanner error={error} /> : null}
      <Button type="submit" loading={busy} disabled={!current || next.length < 8}>{t('password.submit')}</Button>
    </form>
  );
}
