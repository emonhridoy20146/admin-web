'use client';
import { useTranslation } from 'react-i18next';
import { Input, Select } from '@/shared/ui/form';
import { Switch } from '@/shared/ui/primitives';
import { cn } from '@/shared/lib/cn';
import { formatNumber } from '@/shared/lib/format';
import { DAYS, SAMPLING_FIELDS, SHIFT_FIELDS, type Err, type Errors, type Form, type SamplingForm, type SettingDef, type ShiftForm } from '../model/settings-catalog';

type TFn = (k: string, o?: Record<string, unknown>) => string;

/** i18n text of an inline validation message. */
export function errText(t: TFn, e: Err): string {
  const p = e.p ? Object.fromEntries(Object.entries(e.p).map(([k, v]) => [k, k === 'other' ? t(`settings.sampling.${v}`) : typeof v === 'number' ? formatNumber(v) : v])) : undefined;
  return t(`settings.err.${e.key}`, p);
}

/** The label of one option of a list/enum setting (roles reuse the shared role names). */
export const optionLabel = (t: TFn, o: string) => (o.startsWith('mf_') ? t(`roles.${o}`) : t(`settings.opt.${o}`));

const unitKey = (u: string) => `settings.units.${u}`;

function Suffix({ children }: { children: React.ReactNode }) {
  return <span className="shrink-0 text-sm text-fg-secondary">{children}</span>;
}

function PartError({ id, e, t }: { id: string; e?: Err; t: TFn }) {
  return e ? <p id={id} className="mt-1 text-xs text-danger">{errText(t, e)}</p> : null;
}

/** One typed control for a setting. `errors['']` is the whole-setting message, other keys name a part of a JSON setting. */
export function SettingControl({ def, id, form, onChange, errors, describedBy }: { def: SettingDef; id: string; form: Form; onChange: (f: Form) => void; errors: Errors; describedBy?: string }) {
  const { t: tr } = useTranslation('mf-admin');
  const t = tr as unknown as TFn;
  const whole = errors[''];
  const invalid = !!whole;
  const common = { 'aria-invalid': invalid || undefined, 'aria-describedby': describedBy } as const;

  switch (def.kind) {
    case 'bool':
      return (
        <div className="flex min-h-11 items-center gap-3 text-base text-fg">
          <Switch id={id} checked={form === true} onCheckedChange={(c) => onChange(c)} aria-describedby={describedBy} />
          <span className="tabular">{form === true ? t('settings.on') : t('settings.off')}</span>
        </div>
      );
    case 'enum':
      return (
        <Select id={id} value={String(form)} onChange={(e) => onChange(e.target.value)} {...common}>
          {def.options.map((o) => <option key={o} value={o}>{optionLabel(t, o)}</option>)}
        </Select>
      );
    case 'int':
      return (
        <div className="flex items-center gap-2">
          <Input id={id} type="number" inputMode="numeric" min={def.min} max={def.max} step={1} value={String(form)} onChange={(e) => onChange(e.target.value)} className="tabular w-32" {...common} />
          {def.unit && <Suffix>{t(unitKey(def.unit))}</Suffix>}
        </div>
      );
    case 'money':
      return (
        <div className="flex items-center gap-2">
          <Suffix>{t(unitKey('taka'))}</Suffix>
          <Input id={id} type="number" inputMode="decimal" min={0} step="0.01" value={String(form)} onChange={(e) => onChange(e.target.value)} className="tabular w-40" {...common} />
        </div>
      );
    case 'time':
      return <Input id={id} type="time" value={String(form)} onChange={(e) => onChange(e.target.value)} className="tabular w-40" {...common} />;
    case 'version':
      return <Input id={id} value={String(form)} onChange={(e) => onChange(e.target.value)} inputMode="decimal" placeholder="1.2.3" className="tabular w-40 font-mono" {...common} />;
    case 'prefix':
      return <Input id={id} value={String(form)} maxLength={8} onChange={(e) => onChange(e.target.value)} className="w-40 font-mono" {...common} />;
    case 'pattern':
      return <Input id={id} value={String(form)} onChange={(e) => onChange(e.target.value)} className="font-mono" {...common} />;
    case 'text':
      return <Input id={id} value={String(form)} maxLength={def.max} onChange={(e) => onChange(e.target.value)} {...common} />;
    case 'timeRange': {
      const r = form as { from: string; to: string };
      return (
        <div className="flex flex-wrap items-end gap-3" role="group" aria-labelledby={`${id}-l`}>
          {(['from', 'to'] as const).map((k) => (
            <div key={k}>
              <label htmlFor={`${id}-${k}`} className="mb-1 block text-sm text-fg-secondary">{t(`settings.${k}`)}</label>
              <Input id={`${id}-${k}`} type="time" value={r[k]} onChange={(e) => onChange({ ...r, [k]: e.target.value })} className="tabular w-36" aria-invalid={!!errors[k] || invalid || undefined} aria-describedby={errors[k] ? `${id}-${k}-e` : describedBy} />
              <PartError id={`${id}-${k}-e`} e={errors[k]} t={t} />
            </div>
          ))}
        </div>
      );
    }
    case 'multi': {
      const sel = form as string[];
      const options = [...def.options, ...sel.filter((x) => !def.options.includes(x))];
      return (
        <div role="group" aria-labelledby={`${id}-l`} aria-describedby={describedBy} className="flex flex-wrap gap-2">
          {options.map((o) => {
            const on = sel.includes(o);
            return (
              <label key={o} className={cn('inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm font-medium transition-colors', on ? 'border-primary bg-primary-subtle text-primary-subtle-fg' : 'border-line-strong bg-surface text-fg-secondary hover:bg-surface-hover')}>
                <input type="checkbox" checked={on} onChange={() => onChange(options.filter((x) => (x === o ? !on : sel.includes(x))))} className="size-4 accent-primary" />
                {optionLabel(t, o)}
              </label>
            );
          })}
        </div>
      );
    }
    case 'shift': {
      const s = form as ShiftForm;
      const set = (p: Partial<ShiftForm>) => onChange({ ...s, ...p });
      const part = (k: keyof ShiftForm) => ({ 'aria-invalid': !!errors[k] || undefined, 'aria-describedby': errors[k] ? `${id}-${k}-e` : undefined });
      return (
        <div className="space-y-4" role="group" aria-labelledby={`${id}-l`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-start`} className="mb-1 block text-sm font-medium text-fg">{t('settings.shift.start')}</label>
              <Input id={`${id}-start`} type="time" value={s.start} onChange={(e) => set({ start: e.target.value })} className="tabular w-40" {...part('start')} />
              <PartError id={`${id}-start-e`} e={errors.start} t={t} />
            </div>
            <div>
              <label htmlFor={`${id}-end`} className="mb-1 block text-sm font-medium text-fg">{t('settings.shift.end')}</label>
              <Input id={`${id}-end`} type="time" value={s.end} onChange={(e) => set({ end: e.target.value })} className="tabular w-40" {...part('end')} />
              <PartError id={`${id}-end-e`} e={errors.end} t={t} />
            </div>
            {(['lateGraceMin', 'breakLimitMin'] as const).map((k) => (
              <div key={k}>
                <label htmlFor={`${id}-${k}`} className="mb-1 block text-sm font-medium text-fg">{t(`settings.shift.${k}`)}</label>
                <div className="flex items-center gap-2">
                  <Input id={`${id}-${k}`} type="number" inputMode="numeric" min={SHIFT_FIELDS[k].min} max={SHIFT_FIELDS[k].max} value={s[k]} onChange={(e) => set({ [k]: e.target.value })} className="tabular w-28" {...part(k)} />
                  <Suffix>{t(unitKey('min'))}</Suffix>
                </div>
                <PartError id={`${id}-${k}-e`} e={errors[k]} t={t} />
              </div>
            ))}
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium text-fg">{t('settings.shift.weeklyOff')}</legend>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d) => {
                const on = s.weeklyOff.includes(d);
                return (
                  <label key={d} className={cn('inline-flex min-h-11 min-w-12 cursor-pointer items-center justify-center gap-1.5 rounded-sm border px-3 text-sm font-medium transition-colors', on ? 'border-primary bg-primary-subtle text-primary-subtle-fg' : 'border-line-strong bg-surface text-fg-secondary hover:bg-surface-hover')}>
                    <input type="checkbox" checked={on} onChange={() => set({ weeklyOff: on ? s.weeklyOff.filter((x) => x !== d) : [...s.weeklyOff, d] })} className="size-4 accent-primary" aria-label={t(`settings.daysLong.${d}`)} />
                    {t(`settings.days.${d}`)}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>
      );
    }
    case 'sampling': {
      const s = form as SamplingForm;
      return (
        <div className="grid gap-4 sm:grid-cols-2" role="group" aria-labelledby={`${id}-l`}>
          {(Object.keys(SAMPLING_FIELDS) as (keyof typeof SAMPLING_FIELDS)[]).map((k) => (
            <div key={k}>
              <label htmlFor={`${id}-${k}`} className="mb-1 block text-sm font-medium text-fg">{t(`settings.sampling.${k}`)}</label>
              <div className="flex items-center gap-2">
                <Input id={`${id}-${k}`} type="number" inputMode="numeric" min={SAMPLING_FIELDS[k].min} max={SAMPLING_FIELDS[k].max} value={s[k]} onChange={(e) => onChange({ ...s, [k]: e.target.value })} className="tabular w-28" aria-invalid={!!errors[k] || undefined} aria-describedby={errors[k] ? `${id}-${k}-e` : undefined} />
                <Suffix>{t(unitKey(k.endsWith('Sec') ? 'sec' : 'm'))}</Suffix>
              </div>
              <PartError id={`${id}-${k}-e`} e={errors[k]} t={t} />
            </div>
          ))}
        </div>
      );
    }
  }
}
