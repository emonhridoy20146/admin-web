'use client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/ui/button';
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownTrigger } from '@/shared/ui/primitives';
import { exportCsv, exportXlsx, type ExportBundle } from '../model/export';
import { printPage } from '@/shared/ui/print';

/** "Download": CSV (Excel-ready Bangla), Excel workbook, and PDF through the print dialog. Exactly what the filters on screen show. */
export function DownloadMenu({ bundle, disabled }: { bundle: () => ExportBundle; disabled?: boolean }) {
  const { t } = useTranslation('mf-reports');
  const [busy, setBusy] = useState(false);
  const run = async (what: 'csv' | 'xlsx') => {
    setBusy(true);
    try {
      const b = bundle();
      if (what === 'csv') exportCsv(b); else await exportXlsx(b);
      toast.success(t('rep.download.done', { file: `${b.file}.${what}` }));
    } catch {
      toast.error(t('rep.download.failed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <Button variant="secondary" size="sm" disabled={disabled || busy} data-testid="rep-download">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
          {t('rep.download.button')}
          <ChevronDown className="size-4" aria-hidden />
        </Button>
      </DropdownTrigger>
      <DropdownContent className="min-w-60">
        <DropdownLabel>{t('rep.download.label')}</DropdownLabel>
        <DropdownItem onSelect={() => void run('csv')} data-testid="rep-dl-csv"><FileText className="size-4" aria-hidden />{t('rep.download.csv')}</DropdownItem>
        <DropdownItem onSelect={() => void run('xlsx')} data-testid="rep-dl-xlsx"><FileSpreadsheet className="size-4" aria-hidden />{t('rep.download.xlsx')}</DropdownItem>
        <DropdownItem onSelect={() => setTimeout(() => printPage(bundle().file), 50)} data-testid="rep-dl-pdf"><Printer className="size-4" aria-hidden />{t('rep.download.pdf')}</DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );
}
