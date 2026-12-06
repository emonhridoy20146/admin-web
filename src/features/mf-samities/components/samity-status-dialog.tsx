'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '@/shared/ui/overlay';
import { Button } from '@/shared/ui/button';
import { ErrorBanner } from '@/shared/ui/feedback';
import { pickText } from '@/shared/lib/format';
import { useSamityMutations } from '../api/hooks';
import type { MfSamity } from '../model/samity';

/** Confirms turning a samity off (no new members) or on again. */
export function SamityStatusDialog({ samity, onClose }: { samity: MfSamity; onClose: () => void }) {
  const { t } = useTranslation('mf-samities');
  const { t: tc } = useTranslation();
  const m = useSamityMutations();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const off = samity.active;
  const name = `${samity.code} · ${pickText(samity.name)}`;
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await m.patch.mutateAsync({ id: samity.id, body: { active: !off } });
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={off ? t('confirm.deactivateTitle') : t('confirm.activateTitle')}
      description={t(off ? 'confirm.deactivateBody' : 'confirm.activateBody', { name })}
      footer={<><Button variant="secondary" onClick={onClose}>{tc('actions.cancel')}</Button><Button variant={off ? 'destructive' : 'primary'} loading={busy} onClick={run}>{off ? t('deactivate') : t('activate')}</Button></>}
    >
      {error ? <ErrorBanner error={error} className="mb-3" /> : null}
    </Dialog>
  );
}
