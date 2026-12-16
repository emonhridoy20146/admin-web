import { describe, expect, it } from 'vitest';
import { erpLevel, sortSync, syncCounts, syncLevel } from '../model/system';

const now = new Date('2026-11-16T06:00:00Z');
const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();

describe('system health', () => {
  it('grades the ERP link', () => {
    expect(erpLevel({ lagSec: 120, circuit: 'closed', mode: 'live', outboxFailed: 0 })).toBe('ok');
    expect(erpLevel({ lagSec: 1200, circuit: 'closed', mode: 'live', outboxFailed: 0 })).toBe('warn');
    expect(erpLevel({ lagSec: 100, circuit: 'closed', mode: 'live', outboxFailed: 2 })).toBe('warn');
    expect(erpLevel({ lagSec: 100, circuit: 'open', mode: 'live', outboxFailed: 0 })).toBe('bad');
    expect(erpLevel({ lagSec: 4000, circuit: 'closed', mode: 'live', outboxFailed: 0 })).toBe('bad');
    expect(erpLevel(undefined)).toBe('warn');
  });

  it('grades a phone by error, unsent work and silence', () => {
    expect(syncLevel({ lastPullAt: ago(3), lastPushAt: ago(5), pendingReported: 0 }, now)).toBe('ok');
    expect(syncLevel({ lastPullAt: ago(3), lastPushAt: ago(5), pendingReported: 2 }, now)).toBe('warn');
    expect(syncLevel({ lastPullAt: ago(90), lastPushAt: ago(5), pendingReported: 0 }, now)).toBe('warn');
    expect(syncLevel({ lastPullAt: ago(3), lastPushAt: ago(120), pendingReported: 2 }, now)).toBe('bad');
    expect(syncLevel({ lastPullAt: ago(3), lastPushAt: ago(5), pendingReported: 0, lastError: 'x' }, now)).toBe('bad');
  });

  it('sorts problems first and totals unsent work', () => {
    const rows = [
      { userName: 'A', lastPullAt: ago(3), lastPushAt: ago(5), pendingReported: 0 },
      { userName: 'B', lastPullAt: ago(3), lastPushAt: ago(200), pendingReported: 4 },
      { userName: 'C', lastPullAt: ago(3), lastPushAt: ago(5), pendingReported: 1 },
    ];
    expect(sortSync(rows, now).map((r) => r.userName)).toEqual(['B', 'C', 'A']);
    expect(syncCounts(rows, now)).toEqual({ ok: 1, warn: 1, bad: 1, pending: 5 });
  });
});

import { jobLabel, jobsLevel, sortJobs } from '../model/system';

/** FR-SYS-001 (1.88.0 / 1.89.0): scheduled work in plain words. */
describe('scheduled jobs', () => {
  const job = (name: string, state: 'ok' | 'running' | 'late' | 'failed' | 'never') => ({ name, module: 'm', schedule: '* * * * *', state, lastSlotAt: null, lastStartedAt: null, lastFinishedAt: null, lastError: null, runs: 0 });
  const base = { serverTime: '2026-12-13T00:00:00Z', scheduler: { lastTickAt: null, stale: false, staleAfterMin: 20 }, jobs: [job('a', 'ok')], outbox: [] };
  it('a stopped scheduler is the worst, then failures, then late or paused', () => {
    expect(jobsLevel(base)).toBe('ok');
    expect(jobsLevel({ ...base, scheduler: { ...base.scheduler, stale: true } })).toBe('bad');
    expect(jobsLevel({ ...base, jobs: [job('a', 'failed')] })).toBe('bad');
    expect(jobsLevel({ ...base, outbox: [{ type: 't', pending: 1, failed: 2, oldestDueAt: null, paused: false }] })).toBe('bad');
    expect(jobsLevel({ ...base, jobs: [job('a', 'late')] })).toBe('warn');
    expect(jobsLevel(undefined)).toBe('warn');
  });
  it('what needs a look comes first', () => {
    expect(sortJobs([job('z', 'ok'), job('b', 'failed'), job('a', 'late')]).map((j) => j.name)).toEqual(['b', 'a', 'z']);
  });
  it('job names are readable', () => expect(jobLabel('erp.customerRefresh')).toBe('Erp customer refresh'));
});

describe('plainErrorKey', () => {
  it('reads known codes, timeouts, and falls back to a plain sentence', async () => {
    const { plainErrorKey } = await import('../model/system');
    expect(plainErrorKey('IDEMPOTENCY_MISMATCH: collection 7f3a… rejected', 'sync')).toBe('sync.errors.IDEMPOTENCY_MISMATCH');
    expect(plainErrorKey('ERP timeout after 30 s', 'job')).toBe('errors.timeout');
    expect(plainErrorKey('attendance_selfie: upload timed out', 'sync')).toBe('errors.timeout');
    expect(plainErrorKey('Something odd', 'sync')).toBe('sync.errors.generic');
    expect(plainErrorKey('Something odd', 'job')).toBe('errors.generic');
  });
});
