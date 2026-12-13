'use client';
import { useTranslation } from 'react-i18next';
import { MapPinOff, TriangleAlert } from 'lucide-react';
import type { TileNotice } from './tile-layer';

/** The map's own notice (tile fallback): small, at the bottom left, above the map, read out once. */
export function MapNotice({ notice }: { notice: TileNotice }) {
  const { t } = useTranslation();
  if (!notice) return null;
  const Icon = notice === 'down' ? MapPinOff : TriangleAlert;
  return (
    <p role="status" data-testid="map-notice" data-notice={notice} className="pointer-events-none absolute bottom-2 left-2 z-[1000] flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-md border border-line bg-surface px-2 py-1 text-xs text-fg-secondary shadow-e1">
      <Icon className="size-3.5 shrink-0 text-warning" aria-hidden />
      {notice === 'down' ? t('map.tilesDown') : t('map.tilesFallback')}
    </p>
  );
}
