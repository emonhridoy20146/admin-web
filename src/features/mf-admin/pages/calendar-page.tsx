'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { MfPage } from '@/features/mf-session';
import { PageHeader, Section } from '@/shared/ui/page';
import { Button } from '@/shared/ui/button';
import { Field, Input } from '@/shared/ui/form';
import { ErrorBanner, Skeleton } from '@/shared/ui/feedback';
import { formatDate, pickText } from '@/shared/lib/format';
import { useCalendarMutations, useHolidays, useShifts } from '../api/hooks';
import { FormDialog, Table, Td } from '../components/ui';

export function CalendarPage() {
  return <MfPage permission="mf.settings.manage"><Inner /></MfPage>;
}

function Inner() {
  const { t } = useTranslation('mf-admin');
  const h = useHolidays();
  const s = useShifts();
  const m = useCalendarMutations();
  const [dlg, setDlg] = useState<'holiday' | 'shift' | null>(null);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('17:00');
  return (
    <>
      <PageHeader title={t('calendar.title')}><span>{t('calendar.subtitle')}</span></PageHeader>
      {h.error ? <ErrorBanner error={h.error} onRetry={() => h.refetch()} /> : null}
      <Section title={t('calendar.holidays')} actions={<Button size="sm" onClick={() => setDlg('holiday')}><Plus className="size-4" />{t('calendar.addHoliday')}</Button>}>
        {h.isLoading ? <Skeleton className="h-24 w-full" /> : (
          <Table head={[t('calendar.date'), t('calendar.name'), '']} empty={h.data?.items.length ? undefined : t('calendar.noHolidays')}>
            {(h.data?.items ?? []).map((x) => (
              <tr key={x.id}>
                <Td>{formatDate(x.date)}</Td><Td>{pickText(x.name)}</Td>
                <Td className="text-right"><Button size="sm" variant="secondary" loading={m.delHoliday.isPending} onClick={() => m.delHoliday.mutate(x.id)}>{t('common.delete')}</Button></Td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
      <Section title={t('calendar.shifts')} actions={<Button size="sm" onClick={() => setDlg('shift')}><Plus className="size-4" />{t('calendar.addShift')}</Button>} className="mt-6">
        <Table head={[t('calendar.name'), t('calendar.start'), t('calendar.end')]} empty={s.data?.items.length ? undefined : t('calendar.noShifts')}>
          {(s.data?.items ?? []).map((x) => <tr key={x.id}><Td>{pickText(x.name)}</Td><Td>{x.startTime}</Td><Td>{x.endTime}</Td></tr>)}
        </Table>
      </Section>
      {dlg ? (
        <FormDialog
          open
          onOpenChange={(o) => !o && setDlg(null)}
          title={dlg === 'holiday' ? t('calendar.addHoliday') : t('calendar.addShift')}
          submitLabel={t('common.save')}
          disabled={!name.trim() || (dlg === 'holiday' && !date)}
          onSubmit={() => (dlg === 'holiday' ? m.addHoliday.mutateAsync({ date, name: { bn: name.trim() } }) : m.addShift.mutateAsync({ name: { bn: name.trim() }, startTime: start, endTime: end, graceMin: 15, breakMin: 60 }))}
        >
          <Field label={t('calendar.name')} required>{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          {dlg === 'holiday' ? <Field label={t('calendar.date')} required>{(id) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field> : (
            <>
              <Field label={t('calendar.start')}>{(id) => <Input id={id} type="time" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
              <Field label={t('calendar.end')}>{(id) => <Input id={id} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
            </>
          )}
        </FormDialog>
      ) : null}
    </>
  );
}
