import { useMfSession } from '@/shared/auth/mf-session';

/** Permission keys (`mf.*`) and sub-flags (`mf.module.*`) of the signed-in MF user: a widget the user lacks is left out, never shown as an error. */
export function useMfGate() {
  const perms = useMfSession((s) => s.permissions);
  const flags = useMfSession((s) => s.flags);
  const can = (key: string) => perms.has(key);
  const flag = (key: string) => flags[key] === true;
  /** key and (optional) module flag together: what a page needs to open for this user */
  const open = (key: string, moduleFlag?: string) => can(key) && (!moduleFlag || flag(moduleFlag));
  return { can, flag, open };
}
