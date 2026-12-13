'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Dialog } from '@/shared/ui/overlay';
import { Button } from '@/shared/ui/button';
import { formatNumber } from '@/shared/lib/format';
import { logout } from '@/features/auth';
import { hardNavigate, hereForNext, loginUrl } from '@/shared/lib/hard-nav';
import { onOtherTabs, tellOtherTabs } from '@/shared/auth/tab-sync';

const IDLE_MS = 30 * 60_000; // OD-W05
const WARN_MS = 28 * 60_000;

/**
 * Idle timeout 30 min with a warning at 28 (FR-W-002). Activity in any open tab counts for all of them, and signing
 * out in one tab signs out the others (owner decision 2026-12-12; `shared/auth/tab-sync`).
 */
export function IdleWatcher() {
  const { t } = useTranslation();
  const router = useRouter();
  const last = useRef(Date.now());
  const [warn, setWarn] = useState(false);
  const [left, setLeft] = useState(120);

  useEffect(() => {
    let told = 0;
    const bump = () => {
      if (warn) return;
      last.current = Date.now();
      // at most every 10 s: enough for a 30-minute timer, quiet on the channel
      if (last.current - told >= 10_000) {
        told = last.current;
        tellOtherTabs({ type: 'activity' });
      }
    };
    const offTabs = onOtherTabs((m) => {
      if (m.type === 'activity') {
        // the receiver's own clock: tabs never compare each other's times
        last.current = Date.now();
        setWarn(false);
      } else {
        // a full page load drops the in-memory session; clearing it first would let the shell redirect on its own and
        // lose the reason
        hardNavigate(loginUrl({ reason: 'signed_out', next: hereForNext() }));
      }
    });
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = setInterval(() => {
      const idle = Date.now() - last.current;
      if (idle >= IDLE_MS) {
        clearInterval(timer);
        void logout().then(() => hardNavigate(loginUrl({ reason: 'expired', next: hereForNext() })));
      } else if (idle >= WARN_MS) {
        setWarn(true);
        setLeft(Math.ceil((IDLE_MS - idle) / 1000));
      }
    }, 1000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(timer);
      offTabs();
    };
  }, [warn, router]);

  return (
    <Dialog
      open={warn}
      onOpenChange={(o) => {
        if (!o) {
          last.current = Date.now();
          setWarn(false);
        }
      }}
      title={t('session.idleTitle')}
      description={t('session.idleBody', { s: formatNumber(left) })}
      footer={
        <Button
          variant="primary"
          onClick={() => {
            last.current = Date.now();
            setWarn(false);
            tellOtherTabs({ type: 'activity' });
          }}
        >
          {t('session.stay')}
        </Button>
      }
    />
  );
}
