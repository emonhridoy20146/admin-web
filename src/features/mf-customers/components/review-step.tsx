'use client';
import { CalendarClock, ClipboardCheck, Landmark, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/shared/ui/badge';
import { formatDate, formatMoney, formatNumber, getFormatPrefs, toBnDigits } from '@/shared/lib/format';
import { Notice, ReviewGroup, Row as BaseRow } from './wizard-ui';
import { buildSchedule, maskNid, spacedPhone, takaToPoisha, type Errors, type NewCustomerForm, type Schedule, type Step } from '../model/new-customer';

const dial = () => (getFormatPrefs().bnDigits ? toBnDigits('+88') : '+88');


/** An empty value reads "Not given" (the owner left it out on purpose), never a bare dash. */
function Row(p: React.ComponentProps<typeof BaseRow>) {
  const { t } = useTranslation('mf-customers');
  return <BaseRow {...p} none={t('wiz.review.none')} />;
}
const FREQ = (f: NewCustomerForm['frequency']) => `freq.${f}`;

/** The instalment plan as a preview: tiles for count / amount / first due / maturity, and a note when the sum differs from the receivable. */
export function SchedulePreview({ f, schedule, compact }: { f: NewCustomerForm; schedule: Schedule | null; compact?: boolean }) {
  const { t } = useTranslation('mf-customers');
  if (!f.planOn) return <Notice tone="neutral" title={t('wiz.review.scheduleTitle')}>{t('wiz.review.noPlan')}</Notice>;
  if (!schedule) return null;
  if (schedule.count === 0) return <Notice tone="warning" role="alert" title={t('wiz.review.scheduleTitle')}>{t('wiz.review.tooShort')}</Notice>;
  const tiles: [string, string][] = [
    [t('wiz.review.count'), t('wiz.review.countValue', { n: formatNumber(schedule.count) })],
    [t('wiz.review.each'), formatMoney(schedule.instalmentPoisha)],
    [`${t('wiz.review.firstDue')} (${t('wiz.review.estimated')})`, formatDate(schedule.firstDue)],
    [`${t('wiz.review.lastDue')} (${t('wiz.review.estimated')})`, formatDate(schedule.lastDue)],
    ...(compact ? [] : ([[t('wiz.review.maturity'), formatDate(schedule.maturity)], [t('wiz.review.total'), formatMoney(schedule.totalPoisha)]] as [string, string][])),
  ];
  const diff = schedule.diffPoisha;
  return (
    <section className="rounded-md border border-line bg-surface shadow-e1" aria-label={t('wiz.review.scheduleTitle')}>
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5 sm:px-5"><CalendarClock className="size-4 text-primary" aria-hidden /><h3 className="text-md font-semibold text-fg">{t('wiz.review.scheduleTitle')}</h3><Badge tone="info" icon={false}>{t('wiz.review.estimated')}</Badge><span className="ms-auto text-sm text-fg-tertiary">{t(FREQ(f.frequency))}</span></header>
      <dl className={`grid grid-cols-2 gap-px bg-line ${compact ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
        {tiles.map(([k, v]) => <div key={k} className="bg-surface px-4 py-3 sm:px-5"><dt className="text-sm text-fg-tertiary">{k}</dt><dd className="mt-0.5 text-lg font-semibold tabular text-fg">{v}</dd></div>)}
      </dl>
      <div className="space-y-2 p-4 sm:px-5">
        {diff === 0 ? <Notice tone="success" title={t('wiz.review.exact')} /> : <Notice tone="warning" title={t(diff > 0 ? 'wiz.review.over' : 'wiz.review.short', { amount: formatMoney(Math.abs(diff)) })} />}
        {compact ? null : <p className="text-sm text-fg-tertiary">{t('wiz.review.scheduleNote')}</p>}
      </div>
    </section>
  );
}

/** Step 5: everything entered, read-only, grouped; each group's "Edit" jumps to its step. NID shown masked (last 4 only). */
export function ReviewStep({ f, samity, branchLabel, errors, onEdit }: { f: NewCustomerForm; samity: string; branchLabel: string; errors: Errors; onEdit: (s: Step) => void }) {
  const { t } = useTranslation('mf-customers');
  const edit = t('wiz.review.edit');
  const rec = takaToPoisha(f.receivableTaka);
  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 text-sm text-fg-secondary"><ClipboardCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{t('wiz.review.intro')}</p>
      <ReviewGroup icon={UserRound} title={t('wiz.steps.member')} editLabel={edit} onEdit={() => onEdit('member')}>
        <Row label={t('f.branch')} full>{branchLabel}</Row>
        <Row label={t('samity.label')} full>{samity}</Row>
        <Row label={t('f.nameBn')}>{f.nameBn}</Row>
        <Row label={t('f.nameEn')}>{f.nameEn}</Row>
        <Row label={t('f.father')}>{f.fatherName}</Row>
        <Row label={t('f.mother')}>{f.motherName}</Row>
      </ReviewGroup>
      <ReviewGroup icon={Phone} title={t('wiz.steps.contact')} editLabel={edit} onEdit={() => onEdit('contact')}>
        <Row label={t('f.phone')} mono>{f.phone ? `${dial()} ${spacedPhone(f.phone).replace(/^\+?88\s?/, '')}` : ''}</Row>
        <Row label={t('f.nid')} mono>{f.nid ? <>{maskNid(f.nid)} <span className="font-sans text-sm text-fg-tertiary">({t('wiz.review.nidMasked')})</span></> : ''}</Row>
        <Row label={t('wiz.review.address')} full>{f.line.trim()}</Row>
      </ReviewGroup>
      <ReviewGroup icon={ShieldCheck} title={t('wiz.steps.guarantor')} editLabel={edit} onEdit={() => onEdit('guarantor')}>
        <Row label={t('f.gName')}>{f.gName}</Row>
        <Row label={t('f.relation')}>{f.gRelation}</Row>
        <Row label={t('f.gPhone')} mono>{f.gPhone ? `${dial()} ${spacedPhone(f.gPhone).replace(/^\+?88\s?/, '')}` : ''}</Row>
        <Row label={t('f.gAddress')} full>{f.gAddress}</Row>
      </ReviewGroup>
      <ReviewGroup icon={Landmark} title={t('wiz.steps.loan')} editLabel={edit} onEdit={() => onEdit('loan')}>
        <Row label={t('f.receivable')}>{rec ? <span className="text-lg font-semibold tabular">{formatMoney(rec)}</span> : ''}</Row>
        <Row label={t('f.takenOn')}>{f.takenOn ? formatDate(f.takenOn) : ''}</Row>
        <Row label={t('f.maturity')}>{f.maturityDate ? formatDate(f.maturityDate) : ''}</Row>
        <Row label={t('f.bookNo')} mono>{f.bookLoanNo.trim()}</Row>
        <Row label={t('f.planOn')}>{f.planOn ? `${formatMoney(takaToPoisha(f.instalmentTaka) ?? 0)} · ${t(FREQ(f.frequency))}` : t('wiz.review.none')}</Row>
      </ReviewGroup>
      <SchedulePreview f={f} schedule={buildSchedule(f)} />
      {Object.keys(errors).length ? <Notice tone="danger" role="alert" title={t('wiz.review.fixFirst')} /> : null}
    </div>
  );
}
