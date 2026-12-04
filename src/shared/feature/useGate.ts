import { useSession } from '../auth/session';
import { useMfSession } from '../auth/mf-session';
import { holds, type Gate } from './registry';

/** Ashar Alo keys (`mf.*`, including the sub-flags `mf.module.*`) come from the MF session, never from Howlader's (ADR-MF-002). */
export const isMf = (k?: string | readonly string[]) => (typeof k === 'string' ? k.startsWith('mf.') : !!k && k.length > 0 && k.every((x) => x.startsWith('mf.')));

export function useGate(): Gate {
  const permissions = useSession((s) => s.permissions);
  const flags = useSession((s) => s.branchFlags ?? s.flags);
  const mfPermissions = useMfSession((s) => s.permissions);
  const mfFlags = useMfSession((s) => s.flags);
  const mfStatus = useMfSession((s) => s.status);
  return {
    can: (k) => (isMf(k) ? mfStatus === 'authenticated' && holds(mfPermissions, k) : holds(permissions, k)),
    flag: (k) => (!k ? true : k.startsWith('mf.') ? mfFlags[k] === true : flags[k] === true),
  };
}
