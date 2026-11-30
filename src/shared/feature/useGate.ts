import { useSession } from '../auth/session';
import { holds, type Gate } from './registry';

export function useGate(): Gate {
  const permissions = useSession((s) => s.permissions);
  const flags = useSession((s) => s.branchFlags ?? s.flags);
  return {
    can: (k) => holds(permissions, k),
    flag: (k) => (k ? flags[k] === true : true),
  };
}
