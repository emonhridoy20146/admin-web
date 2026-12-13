/**
 * Full page navigation for auth redirects (FR-W-002 fix 2026-12-02). A client-router redirect to /login/ fetches
 * /login/index.txt (the RSC payload). After a new deploy that payload belongs to another build, and Next falls back
 * to a hard navigation to the .txt URL itself, so the owner saw raw flight text. Loading the HTML route always works
 * and also drops the old build's JavaScript.
 */
export function hardNavigate(url: string): void {
  window.location.assign(url);
}

/**
 * Where to go after signing in. `next` comes from the address bar, so anyone can write it into a link: only a path of
 * this panel is accepted ("/customers/?filter=overdue"). An absolute URL, "//host", a backslash form or anything with
 * control characters falls back to the overview. Without this, `/login/?next=https://…` sent a freshly signed-in admin
 * to another site (open redirect).
 */
export function safeNext(raw: string | null | undefined): string {
  if (!raw || raw[0] !== '/' || raw[1] === '/' || raw.includes('\\') || /[\u0000-\u001f\u007f]/.test(raw)) return '/';
  if (raw === '/login' || raw.startsWith('/login/') || raw.startsWith('/login?')) return '/';
  return raw;
}

/** The page the admin is on, with its filters and open drawer, to come back to after signing in again. */
export function hereForNext(): string {
  return typeof window === 'undefined' ? '/' : safeNext(window.location.pathname + window.location.search);
}

/** `/login/` with `next` (where to come back to) and/or `reason` (expired, forced …). */
export function loginUrl(opts: { next?: string; reason?: string } = {}): string {
  const q = new URLSearchParams();
  if (opts.next && opts.next !== '/') q.set('next', opts.next);
  if (opts.reason) q.set('reason', opts.reason);
  const s = q.toString();
  return s ? `/login/?${s}` : '/login/';
}

const CHUNK_ERROR = /ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;
const RELOAD_KEY = 'fos.deployReloadAt';

/** A script or chunk of the running build is gone: a new version was deployed. */
export function isDeployChangeError(e: unknown): boolean {
  if (!e) return false;
  const name = typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
  const msg = typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  return name === 'ChunkLoadError' || CHUNK_ERROR.test(msg);
}

/**
 * Reloads the page once when a chunk of the old build cannot be loaded (new deploy). At most once a minute, so a
 * really missing file cannot loop; the marker holds only a time (no token, no personal data).
 */
export function reloadForNewDeploy(now: number = Date.now(), storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeSession()): boolean {
  try {
    const last = Number(storage?.getItem(RELOAD_KEY) ?? 0);
    if (now - last < 60_000) return false;
    storage?.setItem(RELOAD_KEY, String(now));
  } catch {
    // storage blocked: reload anyway, the browser's own cache rules stop a loop
  }
  window.location.reload();
  return true;
}

function safeSession(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Listens for chunk load failures (script errors and rejected dynamic imports) and reloads into the new build. */
export function watchDeployChange(): () => void {
  const onError = (ev: ErrorEvent) => {
    if (isDeployChangeError(ev.error ?? ev.message)) reloadForNewDeploy();
  };
  const onRejection = (ev: PromiseRejectionEvent) => {
    if (isDeployChangeError(ev.reason)) reloadForNewDeploy();
  };
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
