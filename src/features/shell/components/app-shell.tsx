'use client';
import { Suspense, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ChevronDown, HandCoins, Lock, PanelLeftClose, PanelLeftOpen, PowerOff, WifiOff } from 'lucide-react';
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
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/feedback';
import { Tooltip } from '@/shared/ui/primitives';
import { BrandMark } from '@/features/auth';
import { Header } from './header';
import { IdleWatcher } from './idle-watcher';
import { CommandPalette } from './command-palette';
import { PrintMasthead } from './print-masthead';
import { useBranchSync } from './branch-switcher';
import { countLabel, foldChange, isFolded, isForeign, lastTabHref, useBadgeSum, useRememberFilters } from './nav-state';
import { useBranchFlags, useErpFreshnessWatch, useMe } from '../api/queries';
import { hardNavigate, hereForNext, loginUrl } from '@/shared/lib/hard-nav';

// Ashar Alo (`business`) is the other business: it closes the sidebar, below Howlader's groups and Administration.
const GROUPS: NavGroup[] = ['top', 'field', 'people', 'insights', 'admin', 'business'];

/**
 * Small muted labels above the groups (design guide §2.4b). Insights and Administration share one label; Microfinance is
 * set apart by a divider and its own label only, never by colour.
 */
const GROUP_LABEL: Partial<Record<NavGroup, string>> = {
  field: 'shell:groups.operations',
  people: 'shell:groups.operations',
  insights: 'shell:groups.manage',
  admin: 'shell:groups.manage',
  business: 'mf-session:businessLabel',
};

/** One look for every row (heading or page): 40 px, 14 px medium, 20 px icon; 44 px on touch screens. */
const ROW = 'group relative flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-[var(--dur-fast)] [@media(pointer:coarse)]:h-11 focus-visible:outline-2 focus-visible:-outline-offset-2';
const IDLE = 'text-sidebar-fg hover:bg-sidebar-hover';
const ON = 'bg-sidebar-active-bg text-sidebar-active-fg font-semibold';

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
          if (!ok) hardNavigate(loginUrl({ next: hereForNext() }));
        });
    else if (status === 'anonymous') hardNavigate(loginUrl({ next: hereForNext() }));
  }, [status, pathname]);

  // A Howlader admin with a linked MF account gets the MF session silently when the master flag is on (FR-MF-021).
  const mfModule = useSession((s) => s.flags['module.microfinance'] === true);
  useEffect(() => {
    if (status === 'authenticated' && mfModule && !mustChange) void ensureMfSession();
  }, [status, mfModule, mustChange]);

  useEffect(() => {
    if (status === 'authenticated' && mustChange) router.replace(`/change-password/?next=${encodeURIComponent(hereForNext())}`);
  }, [status, mustChange, router, pathname]);

  useEffect(() => {
    const off = onForcedLogout((reason) => hardNavigate(loginUrl({ reason, next: hereForNext() })));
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
          'fixed inset-y-0 start-0 z-20 hidden flex-col border-e border-sidebar-line bg-sidebar-bg transition-[width] duration-[var(--dur-base)] ease-standard md:flex print:hidden',
          collapsed ? 'w-16' : 'w-16 lg:w-[248px]',
        )}
      >
        <SidebarContent collapsed={collapsed} />
      </aside>
      <D.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-40 bg-overlay animate-fade md:hidden" />
          <D.Content className="fixed inset-y-0 start-0 z-40 flex w-[min(300px,86vw)] flex-col bg-sidebar-bg shadow-e3 animate-drawer focus:outline-none md:hidden">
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
  const navRef = useRef<HTMLElement>(null);
  // the open page is always in view, also when it sits low in the menu (a Microfinance page)
  // Only on a new page, and only the menu's own scroll: scrollIntoView would also scroll the page and its open popovers.
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current=page]');
    if (!nav || !el) return;
    const top = el.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (top < 0 || top + el.offsetHeight > nav.clientHeight) nav.scrollTop += top - nav.clientHeight / 3;
  }, [pathname]);
  const mfPage = pathname === '/mf' || pathname.startsWith('/mf/');
  const isActive = (r: NavRoute) => (r.path === '/' ? pathname === '/' : pathname === r.path || pathname.startsWith(r.path.replace(/\/$/, '') + '/'));

  return (
    <>
      <div className={cn('flex h-14 shrink-0 items-center gap-2.5 px-4', !wide && 'lg:justify-center lg:px-0', !mobile && 'max-lg:justify-center max-lg:px-0')}>
        {/* on a Microfinance page the brand is Ashar Alo's, so the other business is not shown as Howlader's */}
        <Link href={mfPage ? '/mf/dashboard/' : '/'} className="flex items-center gap-2.5" aria-label={mfPage ? t('mf-session:brandName') : t('appName')}>
          {mfPage ? (
            <span className="grid size-7 place-items-center rounded-md bg-sidebar-mf-bg text-sidebar-fg ring-1 ring-sidebar-mf-line ring-inset" aria-hidden>
              <HandCoins className="size-4" />
            </span>
          ) : (
            <BrandMark className="size-7" />
          )}
          <span className={cn('leading-tight', wide ? (mobile ? '' : 'hidden lg:block') : 'hidden')}>
            <span className="block text-base font-semibold text-fg">{mfPage ? t('mf-session:brandName') : t('appName')}</span>
            <span className="block text-xs text-fg-secondary">{mfPage ? t('mf-session:brandTagline') : t('appTagline')}</span>
          </span>
        </Link>
      </div>
      {/* a tap on a link closes the phone menu even when it opens the page already shown; a section heading does not */}
      <nav ref={navRef} className="scrollbar-thin flex-1 overflow-y-auto px-3 pt-2 pb-4" aria-label={t('nav.menu')} onClick={(e) => (e.target as HTMLElement).closest('a') && onNavigate?.()}>
        {/* FR-W-075 (ADR-W32): sections fold open into their pages; groups are separated by a rule */}
        {GROUPS.map((g, gi) => {
          const items = entries.filter((e) => e.group === g);
          if (!items.length) return null;
          const label = GROUP_LABEL[g];
          const prev = GROUPS.slice(0, gi).filter((p) => entries.some((e) => e.group === p)).at(-1);
          const showLabel = label && (!prev || GROUP_LABEL[prev] !== label);
          const mf = g === 'business';
          return (
            <ul key={g} className={cn('space-y-0.5', prev && (showLabel ? 'mt-5' : 'mt-0.5'), !wide && prev && 'mt-2 border-t border-sidebar-line pt-2',
              // Ashar Alo, the other business: one very soft tint panel behind its label and items (design guide §2.4b)
              mf && 'mt-4 -mx-1.5 rounded-xl bg-sidebar-mf-bg p-1 pt-3 ring-1 ring-sidebar-mf-line ring-inset',
              mf && !wide && 'mx-0 mt-3 border-0 px-1 pt-1.5',
              mf && !mobile && wide && 'max-lg:mx-0 max-lg:mt-3 max-lg:px-1 max-lg:pt-1.5')}>
              {showLabel && wide ? (
                <li aria-hidden className={cn('px-3 pb-1.5 text-[11px] leading-4 font-semibold tracking-[0.08em] text-sidebar-label uppercase', !mobile && 'hidden lg:block')}>
                  {t(label)}
                </li>
              ) : null}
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
        <div className="hidden border-t border-sidebar-line p-3 lg:block">
          <Button variant="ghost" size="sm" className={cn('w-full justify-start text-sidebar-fg hover:bg-sidebar-hover', collapsed && 'justify-center px-0')} onClick={() => setUi({ sidebarCollapsed: !collapsed })} aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}>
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
  const opened = useUi((s) => s.navOpen);
  const pathname = usePathname();
  const setUi = useUi((s) => s.set);
  const listId = useId();
  const { section, tabs } = nav;
  const holds = activeSection === section.id;
  const folded = isFolded(section.id, activeSection, closed, opened, isForeign(section.id, pathname));
  const [badge, probes] = useBadgeSum(tabs.filter((r) => r.useBadge && (!section.badgeFrom || section.badgeFrom.includes(r.path))));
  const label = t(section.title);
  const Icon = section.icon;
  // where the heading shows: always in the phone menu, from lg up in the wide sidebar, never in the icon rail
  const headingShown = wide ? (mobile ? '' : 'hidden lg:flex') : 'hidden';
  const hideWhenFolded = folded && wide ? (mobile ? 'hidden' : 'lg:hidden') : '';
  return (
    <li data-section={section.id} className={cn(!wide && 'mt-1 border-t border-sidebar-line pt-1', !mobile && wide && 'max-lg:mt-1 max-lg:border-t max-lg:border-sidebar-line max-lg:pt-1')}>
      {probes}
      <button
        type="button"
        aria-expanded={!folded}
        aria-controls={listId}
        onClick={() => setUi(foldChange(section.id, folded, closed, opened))}
        className={cn(ROW, IDLE, holds && folded && 'text-sidebar-active-fg', headingShown || 'flex')}
      >
        <Icon className={cn('size-5 shrink-0', holds ? 'text-sidebar-active-fg' : 'text-sidebar-icon')} aria-hidden />
        <span className="truncate">{label}</span>
        {folded && badge ? <CountPill n={badge} className="ms-auto" /> : null}
        <ChevronDown className={cn('size-4 shrink-0 text-sidebar-icon transition-transform duration-[var(--dur-fast)]', !(folded && badge) && 'ms-auto', folded && '-rotate-90 rtl:rotate-90')} aria-hidden />
      </button>
      <ul id={listId} aria-label={t('shell:sections.tabs', { section: label })} className={cn('space-y-0.5', wide && (mobile ? 'mt-0.5 mb-1.5 ms-[21px] border-s border-sidebar-line ps-2' : 'lg:mt-0.5 lg:mb-1.5 lg:ms-[21px] lg:border-s lg:border-sidebar-line lg:ps-2'), hideWhenFolded)}>
        {tabs.map((r) => (
          // the open page's own link starts it afresh (as the tab strip did); the others reopen with their last filters
          <NavItem key={r.path} sub label={t(r.title)} icon={r.icon} badges={r.useBadge ? [r] : []} active={r.path === activePath} wide={wide} mobile={mobile} href={withBranch(r.path === activePath ? `${r.path}/` : lastTabHref(r.path))} />
        ))}
      </ul>
    </li>
  );
}

function CountPill({ n, className }: { n: number; className?: string }) {
  // a count is not an alarm: one neutral tonal pill (design guide §2.4b), capped at 99+
  return <span className={cn('tabular rounded-full bg-sidebar-line px-1.5 text-xs leading-5 font-semibold text-sidebar-fg', className)}>{countLabel(n)}</span>;
}

function NavItem({ label, icon: Icon, badges, active, wide, mobile, href, sub }: { label: string; icon?: LucideIcon; badges: NavRoute[]; active: boolean; wide: boolean; mobile?: boolean; href: string; sub?: boolean }) {
  const [badge, probes] = useBadgeSum(badges);
  // pages inside a section drop their icon in the wide sidebar (the heading carries it) and keep it in the icon rail
  const iconHidden = sub && wide ? (mobile ? 'hidden' : 'lg:hidden') : '';
  const link = (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(ROW, active ? ON : IDLE, sub && wide && (mobile ? 'h-9 px-2.5' : 'lg:h-9 lg:px-2.5'), !wide && 'justify-center px-0', !mobile && wide && 'max-lg:justify-center max-lg:px-0')}
    >
      {Icon && <Icon className={cn('size-5 shrink-0', active ? 'text-sidebar-active-fg' : 'text-sidebar-icon', iconHidden)} aria-hidden />}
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
      <div className="fixed inset-y-0 start-0 hidden w-16 border-e border-sidebar-line bg-sidebar-bg md:block lg:w-[248px] print:hidden" />
      <div className="h-14 border-b border-line bg-surface md:ms-16 lg:ms-[248px] print:hidden" />
    </div>
  );
}
