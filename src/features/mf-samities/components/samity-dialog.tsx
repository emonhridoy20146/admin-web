'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '@/shared/ui/overlay';
import { Button } from '@/shared/ui/button';
import { Field, Input, Select } from '@/shared/ui/form';
import { ErrorBanner } from '@/shared/ui/feedback';
import { isApiError } from '@/shared/api/problem';
import { pickText } from '@/shared/lib/format';
import { useSamityMutations } from '../api/hooks';
import { normalizeSamityCode, samityCodeProblem, SAMITY_CODE_MAX, type MfSamity } from '../model/samity';

export interface BranchOption { id: string; code: string; name: { bn?: string; en?: string } }

/** Create or edit one samity. Code and branch are fixed after creation (the server refuses to change them). */
export function SamityDialog({ samity, branches, defaultBranchId, onClose }: { samity: MfSamity | null; branches: BranchOption[]; defaultBranchId?: string; onClose: () => void }) {
  const { t } = useTranslation('mf-samities');
  const { t: tc } = useTranslation();
  const m = useSamityMutations();
  const [branchId, setBranchId] = useState(samity?.branchId ?? (branches.length === 1 ? branches[0]!.id : (defaultBranchId ?? '')));
  const [code, setCode] = useState(samity?.code ?? '');
  const [bn, setBn] = useState(samity?.name.bn ?? '');
  const [en, setEn] = useState(samity?.name.en ?? '');
  const [note, setNote] = useState(samity?.note ?? '');
  const [attempted, setAttempted] = useState(false);
  const [taken, setTaken] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const codeProblem = samity ? null : samityCodeProblem(code);
  const errors = {
    branch: !samity && !branchId ? t('dialog.branchRequired') : undefined,
    code: taken ? t('dialog.codeTaken') : codeProblem ? t(codeProblem === 'required' ? 'dialog.codeRequired' : 'dialog.codeFormat') : undefined,
    bn: bn.trim() ? undefined : t('dialog.nameBnRequired'),
  };
  const show = (k: keyof typeof errors) => (attempted || (k === 'code' && taken) ? errors[k] : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (errors.branch || errors.code || errors.bn) return;
    setBusy(true);
    setError(null);
    const name = { bn: bn.trim(), ...(en.trim() ? { en: en.trim() } : {}) };
    try {
      if (samity) await m.patch.mutateAsync({ id: samity.id, body: { name, note: note.trim() || null } });
      else await m.create.mutateAsync({ branchId, code: normalizeSamityCode(code), name, ...(note.trim() ? { note: note.trim() } : {}) });
      onClose();
    } catch (err) {
      if (isApiError(err) && err.code === 'SAMITY_CODE_TAKEN') setTaken(true);
      else setError(err);
    } finally {
      setBusy(false);
    }
  };

  const formId = 'samity-form';
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={samity ? t('edit') : t('new')}
      footer={<><Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button><Button type="submit" form={formId} variant="primary" loading={busy}>{samity ? t('dialog.save') : t('dialog.create')}</Button></>}
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-3 pb-2">
        {error ? <ErrorBanner error={error} /> : null}
        <Field label={t('dialog.branch')} required error={show('branch')}>
          {(id, d) => (
            <Select id={id} aria-describedby={d} aria-invalid={!!show('branch')} value={branchId} disabled={!!samity} onChange={(e) => setBranchId(e.target.value)}>
              {branches.length === 1 ? null : <option value="">{t('dialog.branchPlaceholder')}</option>}
              {branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {pickText(b.name)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t('dialog.code')} required help={samity ? t('dialog.codeLocked') : t('dialog.codeHelp')} error={show('code')}>
          {(id, d) => (
            <Input
              id={id}
              aria-describedby={d}
              aria-invalid={!!show('code')}
              className="font-mono"
              value={code}
              disabled={!!samity}
              maxLength={SAMITY_CODE_MAX + 4}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="GLC-01"
              onChange={(e) => { setCode(normalizeSamityCode(e.target.value)); setTaken(false); }}
            />
          )}
        </Field>
        <Field label={t('dialog.nameBn')} required error={show('bn')}>{(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!show('bn')} value={bn} onChange={(e) => setBn(e.target.value)} />}</Field>
        <Field label={`${t('dialog.nameEn')} (${t('dialog.optional')})`}>{(id) => <Input id={id} value={en} onChange={(e) => setEn(e.target.value)} />}</Field>
        <Field label={`${t('dialog.note')} (${t('dialog.optional')})`}>{(id) => <Input id={id} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />}</Field>
      </form>
    </Dialog>
  );
}
