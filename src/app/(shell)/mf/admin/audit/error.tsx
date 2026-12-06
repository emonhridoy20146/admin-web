'use client';
import { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function AuditError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('[mf-audit]', error); }, [error]);
  return (
    <div className="mx-auto mt-20 flex max-w-md flex-col items-center gap-4 px-4 text-center">
      <AlertTriangle className="size-10 text-danger" />
      <h2 className="text-lg font-semibold text-fg">এই পেজে একটি সমস্যা হয়েছে</h2>
      <p className="text-sm text-fg-secondary">Audit log পেজ লোড করতে গিয়ে ত্রুটি হয়েছে। আবার চেষ্টা করুন।</p>
      <pre className="max-w-full overflow-auto rounded-md border border-line bg-surface-subtle p-3 text-xs text-fg-tertiary">{error.message}</pre>
      <button onClick={reset} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary-hover">
        <RefreshCw className="size-4" /> আবার চেষ্টা করুন
      </button>
    </div>
  );
}
