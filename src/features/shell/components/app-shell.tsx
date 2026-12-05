'use client';
import { Suspense, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Lock, PanelLeftClose, PanelLeftOpen, PowerOff, WifiOff } from 'lucide-react';
import * as D from '@radix-ui/react-dialog';
import { cn } from '@/shared/lib/cn';
import { useSession } from '@/shared/auth/session';
import { bootMfOnly, ensureMfSession } from '@/shared/auth/mf-session';
import { onForcedLogout, refreshSession, scheduleProactiveRefresh } from '@/shared/auth/refresh';
import { featureForPath, navEntries, sectionForPath, type NavRoute, type NavSection } from '@/shared/feature/registry';
import { useGate } from '@/shared/feature/useGate';
import type { NavGroup } from '@/shared/feature/types';
import type { LucideIcon } from 'lucide-react';
import { useUi } from '@/shared/lib/ui-store';
import { formatNumber } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/feedback';
import { Tooltip } from '@/shared/ui/primitives';
import { BrandMark } from '@/features/auth';
import { Header } from './header';
import { IdleWatcher } from './idle-watcher';
import { CommandPalette } from './command-palette';
import { PrintMasthead } from './print-masthead';
import { useBranchSync } from './branch-switcher';
import { isFolded, lastTabHref, toggleFold, useBadgeSum, useRememberFilters } from './nav-state';
import { useBranchFlags, useErpFreshnessWatch, useMe } from '../api/queries';
import { hardNavigate, loginUrl } from '@/shared/lib/hard-nav';

// Ashar Alo (`business`) is the other business: it closes the sidebar, below Howlader's groups and Administration.
const GROUPS: NavGroup[] = ['top', 'field', 'people', 'insights', 'admin', 'business'];

/**
 * Sidebar colours (design guide §2.4b, admin-only tokens): every Howlader section has its own accent; Microfinance has a
 * deeper panel. Class names are written out in full so Tailwind sees them.
 */
type Tone = 'inbox' | 'customers' | 'collections' | 'field' | 'staff' | 'reports' | 'admin' | 'mf';
const TONES: Record<Tone, { head: string; icon: string; active: string; bar: string; sub: string }> = {
  inbox: { head: 'bg-nav-inbox-bg text-nav-inbox ring-nav-inbox/30 hover:bg-nav-inbox-bg/70', icon: 'text-nav-inbox', active: 'bg-nav-inbox-bg text-nav-inbox', bar: 'bg-nav-inbox', sub: 'border-nav-inbox/40' },
  customers: { head: 'bg-nav-customers-bg text-nav-customers ring-nav-customers/30 hover:bg-nav-customers-bg/70', icon: 'text-nav-customers', active: 'bg-nav-customers-bg text-nav-customers', bar: 'bg-nav-customers', sub: 'border-nav-customers/40' },
  collections: { head: 'bg-nav-collections-bg text-nav-collections ring-nav-collections/30 hover:bg-nav-collections-bg/70', icon: 'text-nav-collections', active: 'bg-nav-collections-bg text-nav-collections', bar: 'bg-nav-collections', sub: 'border-nav-collections/40' },
  field: { head: 'bg-nav-field-bg text-nav-field ring-nav-field/30 hover:bg-nav-field-bg/70', icon: 'text-nav-field', active: 'bg-nav-field-bg text-nav-field', bar: 'bg-nav-field', sub: 'border-nav-field/40' },
  staff: { head: 'bg-nav-staff-bg text-nav-staff ring-nav-staff/30 hover:bg-nav-staff-bg/70', icon: 'text-nav-staff', active: 'bg-nav-staff-bg text-nav-staff', bar: 'bg-nav-staff', sub: 'border-nav-staff/40' },
  reports: { head: 'bg-nav-reports-bg text-nav-reports ring-nav-reports/30 hover:bg-nav-reports-bg/70', icon: 'text-nav-reports', active: 'bg-nav-reports-bg text-nav-reports', bar: 'bg-nav-reports', sub: 'border-nav-reports/40' },
  admin: { head: 'bg-nav-admin-bg text-nav-admin ring-nav-admin/30 hover:bg-nav-admin-bg/70', icon: 'text-nav-admin', active: 'bg-nav-admin-bg text-nav-admin', bar: 'bg-nav-admin', sub: 'border-nav-admin/40' },
  mf: { head: 'bg-nav-mf-head text-nav-mf-fg ring-nav-mf-line hover:bg-nav-mf-head/80', icon: 'text-nav-mf-fg', active: 'bg-nav-mf-active text-nav-mf-fg', bar: 'bg-nav-mf-fg', sub: 'border-nav-mf-line' },
};
const toneOf = (sectionId: string): Tone | undefined => (sectionId.startsWith('mf-') ? 'mf' : sectionId in TONES ? (sectionId as Tone) : undefined);

export function AppShell({ children }: { children: React.ReactNode }) {
  const status = useSession((s) => s.status);
  const mustChange = useSession((s) => s.user?.mustChangePassword);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'booting')
      // "আশার আলো" preference: the MF cookie restores an MF-only session before Howlader's refresh is tried (ADR-MF-002)
      void bootMfOnly()
        .catch(() => false)
        .then((mfOnly) => (mfOnly ? true : refreshSession()))
        .then((ok) => {
          if (!ok) hardNavigate(loginUrl({ next: pathname }));
        });
    else if (status === 'anonymous') hardNavigate(loginUrl({ next: pathname }));
  }, [status, pathname]);

  // A Howlader admin with a linked MF account gets the MF session silently when the master flag is on (FR-MF-021).
  const mfModule = useSession((s) => s.flags['module.microfinance'] === true);
  useEffect(() => {
    if (status === 'authenticated' && mfModule && !mustChange) void ensureMfSession();
  }, [status, mfModule, mustChange]);

  useEffect(() => {
    if (status === 'authenticated' && mustChange) router.replace(`/change-password/?next=${encodeURIComponent(pathname)}`);
  }, [status, mustChange, router, pathname]);

  useEffect(() => {
    const off = onForcedLogout((reason) => hardNavigate(loginUrl({ reason })));
    const stop = scheduleProactiveRefresh();
    return () => {
      off();
      stop();
    };
  }, []);

  if (status !== 'authenticated' || mustChange) return <ShellSkeleton />;
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <ShellFrame>{children}</ShellFrame>
    </Suspense>
  );
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const online = useOnline();
  const pathname = usePathname();
  const router = useRouter();
  useMe();
  useBranchFlags();
  useBranchSync();
  useErpFreshnessWatch();
  useRememberFilters();
  useEffect(() => setMobileOpen(false), [pathname]);

  useEffect(() => {
    let g = false;
    let gTimer: ReturnType<typeof setTimeout>;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.closest('input,textarea,select,[contenteditable=true]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
        return;
      }
      if (typing) return;
      if (e.key === '/') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === 'g') {
        g = true;
        clearTimeout(gTimer);
        gTimer = setTimeout(() => (g = false), 900);
      } else if (g) {
        const map: Record<string, string> = { i: '/inbox/', c: '/customers/', o: '/', l: '/collections/', h: '/cash/' };
        if (map[e.key]) router.push(map[e.key]!); // client-side: keeps state, no full reload
        g = false;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  return (
    <div className="min-h-dvh bg-bg print:bg-surface">
      <a href="#main" className="sr-only z-[80] rounded-sm bg-primary px-3 py-2 text-primary-fg focus:not-sr-only focus:fixed focus:start-3 focus:top-3">
        {t('skip')}
      </a>
      <aside
        className={cn(
          'fixed inset-y-0 start-0 z-20 hidden flex-col border-e border-line bg-surface-hover transition-[width] duration-[var(--dur-base)] ease-standard md:flex print:hidden',
          collapsed ? 'w-16' : 'w-16 lg:w-[248px]',
        )}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>
      <D.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-40 bg-overlay animate-fade md:hidden" />
          <D.Content className="fixed inset-y-0 start-0 z-40 flex w-[min(300px,86vw)] flex-col bg-surface-hover shadow-e3 animate-drawer focus:outline-none md:hidden">
            <D.Title className="sr-only">{t('nav.menu')}</D.Title>
            <D.Description className="sr-only">{t('nav.menu')}</D.Description>
            <SidebarContent collapsed={false} mobile onNavigate={() => setMobileOpen(false)} />
          </D.Content>
        </D.Portal>
      </D.Root>

      <div className={cn('transition-[padding] duration-[var(--dur-base)] ease-standard md:ps-16 print:ps-0', !collapsed && 'lg:ps-[248px]')}>
        <Header onMenu={() => setMobileOpen(true)} onSearch={() => setPaletteOpen(true)} />
        {!online && (
          <div role="status" className="flex items-center justify-center gap-2 border-b border-warning/30 bg-warning-bg px-4 py-2 text-sm font-medium text-warning print:hidden">
            <WifiOff className="size-4" aria-hidden />
            {t('offline')}
          </div>
        )}
        <main id="main" className="mx-auto w-full max-w-[1600px] px-4 pt-5 pb-16 sm:pt-6 lg:px-6 print:max-w-none print:p-0" data-offline={!online || undefined}>
          <PrintMasthead />
          <ModuleGate>{children}</ModuleGate>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <IdleWatcher />
    </div>
  );
}

function SidebarContent({ collapsed, mobile, onNavigate }: { collapsed: boolean; mobile?: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const gate = useGate();
  const entries = navEntries(gate);
  const pathname = usePathname();
  const sp = useSearchParams();
  const setUi = useUi((s) => s.set);
  const wide = mobile || !collapsed;
  const branch = sp.get('branch');
  const withBranch = (href: string) => (branch ? `${href}${href.includes('?') ? '&' : '?'}branch=${branch}` : href);
  // a section's page is open on the page itself and on pages below it (a customer's page, move requests)
  const hit = sectionForPath(pathname, gate);
  const activeSection = hit?.nav.section.id;
  const isActive = (r: NavRoute) => (r.path === '/' ? pathname === '/' : pathname === r.path || pathname.startsWith(r.path.replace(/\/$/, '') + '/'));

  return (
    <>
      <div className={cn('flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-4', !wide && 'lg:justify-center lg:px-0', !mobile && 'max-lg:justify-center max-lg:px-0')}>
        <Link href="/" className="flex items-center gap-2.5" aria-label={t('appName')}>
          <BrandMark className="size-7" />
          <span className={cn('leading-tight', wide ? (mobile ? '' : 'hidden lg:block') : 'hidden')}>
            <span className="block text-base font-semibold text-fg">{t('appName')}</span>
            <span className="block text-xs text-fg-secondary">{t('appTagline')}</span>
          </span>
        </Link>
      </div>
      {/* a tap on a link closes the phone menu even when it opens the page already shown; a section heading does not */}
      <nav className="scrollbar-thin flex-1 overflow-y-auto px-2 py-3" aria-label={t('nav.menu')} onClick={(e) => (e.target as HTMLElement).closest('a') && onNavigate?.()}>
        {/* FR-W-075 (ADR-W32): sections fold open into their pages; groups are separated by a rule */}
        {GROUPS.map((g) => {
          const items = entries.filter((e) => e.group === g);
          if (!items.length) return null;
          return (
            <ul key={g} className="mt-2 space-y-px border-t border-line/70 pt-2 first:mt-0 first:border-0 first:pt-0">
              {/* the other business gets its own label, so its menu is not read as part of Howlader's */}
              {g === 'business' && wide ? <li aria-hidden className={cn('px-2.5 pb-1 text-xs font-semibold tracking-wide text-info uppercase', !mobile && 'hidden lg:block')}>{t('mf-session:businessLabel')}</li> : null}
              {items.map((e) => {
                if (e.kind === 'route')
                  return <NavItem key={e.route.path} label={t(e.route.title)} icon={e.route.icon} badges={e.route.useBadge ? [e.route] : []} active={!hit && isActive(e.route)} wide={wide} mobile={mobile} href={withBranch(e.route.path)} />;
                const only = e.nav.tabs.length === 1 ? e.nav.tabs[0]! : null;
                // a section with one page this user may open (Reports) is a plain item named after the section
                if (only)
                  return (
                    <NavItem
                      key={e.nav.section.id}
                      label={t(e.nav.section.title)}
                      icon={e.nav.section.icon}
                      badges={only.useBadge ? [only] : []}
                      active={activeSection === e.nav.section.id}
                      tone={toneOf(e.nav.section.id)}
                      wide={wide}
                      mobile={mobile}
                      href={withBranch(lastTabHref(only.path))}
                    />
                  );
                return <NavSectionItem key={e.nav.section.id} nav={e.nav} activeSection={activeSection} activePath={hit?.active.path} wide={wide} mobile={mobile} withBranch={withBranch} />;
              })}
            </ul>
          );
        })}
      </nav>
      {!mobile && (
        <div className="hidden border-t border-line p-2 lg:block">
          <Button variant="ghost" size="sm" className={cn('w-full justify-start text-fg-secondary', collapsed && 'justify-center px-0')} onClick={() => setUi({ sidebarCollapsed: !collapsed })} aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}>
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && t('nav.collapse')}
          </Button>
        </div>
      )}
    </>
  );
}

/**
 * FR-W-075: a sidebar section as a foldable submenu. The heading (a button with aria-expanded) folds it; its pages are
 * listed underneath. The section holding the open page is always unfolded. The icon-only rail has no headings and lists
 * every page as an icon, so folding applies only where the heading is shown.
 */
function NavSectionItem({
  nav,
  activeSection,
  activePath,
  wide,
  mobile,
  withBranch,
}: {
  nav: NavSection;
  activeSection?: string;
  activePath?: string;
  wide: boolean;
  mobile?: boolean;
  withBranch: (href: string) => string;
}) {
  const { t } = useTranslation();
  const closed = useUi((s) => s.navClosed);
  const setUi = useUi((s) => s.set);
  const listId = useId();
  const { section, tabs } = nav;
  const holds = activeSection === section.id;
  const folded = isFolded(section.id, activeSection, closed);
  const [badge, probes] = useBadgeSum(tabs.filter((r) => r.useBadge && (!section.badgeFrom || section.badgeFrom.includes(r.path))));
  const label = t(section.title);
  const Icon = section.icon;
  const tone = toneOf(section.id);
  const look = tone ? TONES[tone] : undefined;
  // where the heading shows: always in the phone menu, from lg up in the wide sidebar, never in the icon rail
  const headingShown = wide ? (mobile ? '' : 'hidden lg:flex') : 'hidden';
  const hideWhenFolded = folded && wide ? (mobile ? 'hidden' : 'lg:hidden') : '';
  return (
    <li
      data-section={section.id}
      className={cn(
        !wide && 'mt-1 border-t border-line/70 pt-1',
        !mobile && wide && 'max-lg:mt-1 max-lg:border-t max-lg:border-line/70 max-lg:pt-1',
        // Ashar Alo is the other business: its whole section, folded or open, sits on a tinted panel so it is not read as Howlader's.
        tone === 'mf' && 'my-1 rounded-md bg-nav-mf-panel p-1 ring-1 ring-nav-mf-line ring-inset',
      )}
    >
      {probes}
      <button
        type="button"
        aria-expanded={!folded}
        aria-controls={listId}
        onClick={() => setUi({ navClosed: toggleFold(section.id, closed) })}
        className={cn(
          'group/sec h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-base font-semibold ring-1 ring-inset transition-colors duration-[var(--dur-fast)] [@media(pointer:coarse)]:h-11',
          // a module heading stands out from its pages: a chip in the section's own colour (Ashar Alo: its deeper panel colour)
          look ? look.head : 'bg-surface text-fg ring-line hover:bg-surface-subtle',
          headingShown || 'flex',
        )}
      >
        <Icon className={cn('size-[18px] shrink-0', look ? look.icon : holds ? 'text-primary' : 'text-fg-secondary')} aria-hidden />
        <span className="truncate">{label}</span>
        {folded && badge ? <CountPill n={badge} className="ms-auto" /> : null}
        <ChevronDown className={cn('size-4 shrink-0 transition-transform duration-[var(--dur-fast)]', !(folded && badge) && 'ms-auto', tone === 'mf' ? 'text-nav-mf-item' : 'text-fg-tertiary', folded && '-rotate-90 rtl:rotate-90')} aria-hidden />
      </button>
      <ul id={listId} aria-label={t('shell:sections.tabs', { section: label })} className={cn('space-y-px', wide && (mobile ? 'ms-4 border-s ps-1' : 'lg:ms-4 lg:border-s lg:ps-1'), wide && (look ? look.sub : 'border-line'), hideWhenFolded)}>
        {tabs.map((r) => (
          // the open page's own link starts it afresh (as the tab strip did); the others reopen with their last filters
          <NavItem key={r.path} sub tone={tone} label={t(r.title)} icon={r.icon} badges={r.useBadge ? [r] : []} active={r.path === activePath} wide={wide} mobile={mobile} href={withBranch(r.path === activePath ? `${r.path}/` : lastTabHref(r.path))} />
        ))}
      </ul>
    </li>
  );
}

function CountPill({ n, className }: { n: number; className?: string }) {
  return <span className={cn('tabular rounded-full bg-danger-bg px-1.5 text-xs leading-5 font-semibold text-danger ring-1 ring-danger/15 ring-inset', className)}>{formatNumber(n > 99 ? 99 : n)}</span>;
}

function NavItem({ label, icon: Icon, badges, active, wide, mobile, href, sub, tone }: { label: string; icon?: LucideIcon; badges: NavRoute[]; active: boolean; wide: boolean; mobile?: boolean; href: string; sub?: boolean; tone?: Tone }) {
  const [badge, probes] = useBadgeSum(badges);
  const look = tone ? TONES[tone] : undefined;
  const link = (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 transition-colors duration-[var(--dur-fast)] [@media(pointer:coarse)]:h-11',
        sub ? 'text-sm' : 'text-base',
        active
          ? cn('font-semibold', look ? look.active : 'bg-primary-subtle text-primary-subtle-fg')
          : tone === 'mf'
            ? 'font-medium text-nav-mf-item hover:bg-nav-mf-active/60 hover:text-nav-mf-fg'
            : 'font-medium text-fg-secondary hover:bg-surface hover:text-fg',
        // a lone Microfinance page (no submenu) carries the panel colour itself
        tone === 'mf' && !sub && 'my-1 bg-nav-mf-panel ring-1 ring-nav-mf-line ring-inset',
        tone === 'mf' && !sub && active && 'bg-nav-mf-active',
        !wide && 'justify-center px-0',
        !mobile && wide && 'max-lg:justify-center max-lg:px-0',
      )}
    >
      {active && <span className={cn('absolute inset-y-1.5 start-0 w-[3px] rounded-full', look ? look.bar : 'bg-primary')} aria-hidden />}
      {Icon && <Icon className={cn('shrink-0', sub ? 'size-4' : 'size-[18px]', active ? (look ? look.icon : 'text-primary') : tone === 'mf' ? 'text-nav-mf-item' : 'text-fg-tertiary group-hover:text-fg-secondary')} aria-hidden />}
      <span className={cn('truncate', !wide && 'sr-only', !mobile && wide && 'max-lg:sr-only')}>{label}</span>
      {badge ? (
        <CountPill
          n={badge}
          className={cn(
            'ms-auto',
            (!wide || (!mobile && wide)) && 'absolute -top-0.5 end-0.5 ms-0 min-w-4 px-1 text-center text-[10px] leading-4',
            !mobile && wide && 'lg:static lg:ms-auto lg:px-1.5 lg:text-xs lg:leading-5',
          )}
        />
      ) : null}
    </Link>
  );
  return (
    <li>
      {probes}
      {wide ? link : <Tooltip content={label} side="right">{link}</Tooltip>}
    </li>
  );
}

/** Hides disabled modules and pages without permission (W-E9). Direct URLs show a calm explanation. */
function ModuleGate({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const gate = useGate();
  const hit = featureForPath(pathname);
  if (hit && !gate.flag(hit.manifest.flag))
    return (
      <EmptyState
        icon={PowerOff}
        title={t('moduleOff.title')}
        body={t('moduleOff.body')}
        className="mt-16"
        action={gate.can('flag.manage') ? <Link href="/admin/flags/" className="text-primary hover:underline">{t('moduleOff.manage')}</Link> : undefined}
      />
    );
  if (hit && !gate.can(hit.route.permission)) return <EmptyState icon={Lock} title={t('forbidden.title')} body={t('forbidden.body')} className="mt-16" />;
  return <>{children}</>;
}

function useOnline() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(navigator.onLine);
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

function ShellSkeleton() {
  return (
    <div className="min-h-dvh bg-bg" aria-busy="true">
      <div className="fixed inset-y-0 start-0 hidden w-16 border-e border-line bg-surface-hover md:block lg:w-[248px] print:hidden" />
      <div className="h-14 border-b border-line bg-surface md:ms-16 lg:ms-[248px] print:hidden" />
    </div>
  );
}
