'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pickText } from '@/shared/lib/format';
import { useMfSession } from '@/shared/auth/mf-session';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { Field, Input, Select } from '@/shared/ui/form';
import { Dialog } from '@/shared/ui/overlay';
import type { MfCustomer } from '../api/hooks';
import { samityOf, useBranchSamities, useSetSamity } from '../api/samity';

/**
 * Move the member to another samity of the same branch (or out of any). The reason is optional.
 * A staff member who is limited to some samities cannot take a member out of every samity: the server refuses that, so the choice is not offered.
 */
export function SamityDialog({ c, onClose }: { c: MfCustomer; onClose: () => void }) {
  const { t } = useTranslation('mf-customers');
  const me = useMfSession((s) => s.me) as { samityIds?: string[] } | null;
  const restricted = (me?.samityIds?.length ?? 0) > 0;
  const list = useBranchSamities(c.branch.id);
  const m = useSetSamity();
  const cur = samityOf(c);
  const [to, setTo] = useState(cur?.id ?? '');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<unknown>(null);
  const options = list.data ?? [];
  // the member's own samity stays in the list even when it was deactivated since, so the dialog can show where they are now
  const withCurrent = cur && !options.some((s) => s.id === cur.id) ? [{ id: cur.id, code: cur.code, name: cur.name }, ...options] : options;
  const unchanged = to === (cur?.id ?? '');
  const save = () => m.mutateAsync({ c, samityId: to || null, reason: reason.trim() || undefined }).then(onClose, setError);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={t('samity.changeTitle')} description={`${pickText(c.name)} · ${c.code}`}
      footer={<><Button variant="secondary" onClick={onClose}>{t('cancel')}</Button><Button variant="primary" disabled={unchanged || list.isLoading} loading={m.isPending} onClick={save}>{t('d.save')}</Button></>}>
      <div className="space-y-3">
        {error ? <ErrorBanner error={error} /> : null}
        {list.error ? <ErrorBanner error={list.error} /> : null}
        <Field label={t('samity.label')} help={t('samity.changeHelp', { branch: c.branch.code })}>
          {(id, d) => (
            <Select id={id} aria-describedby={d} value={to} onChange={(e) => setTo(e.target.value)} data-testid="samity-select">
              {restricted ? null : <option value="">{t('samity.none')}</option>}
              {withCurrent.map((s) => <option key={s.id} value={s.id}>{s.code} · {pickText(s.name)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t('samity.reason')}>{(id) => <Input id={id} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
