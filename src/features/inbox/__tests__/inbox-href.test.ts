import { describe, expect, it } from 'vitest';
import { inboxHref } from '../components/inbox-item';

describe('inboxHref', () => {
  it('1.89.0: the scheduler-stale alert opens the System page jobs card', () => expect(inboxHref('/system/jobs')).toBe('/admin/system/#jobs'));
  it('the address requests list keeps its panel address', () => expect(inboxHref('/customers/address-requests?status=pending')).toBe('/address-requests/?status=pending'));
  it('other links as sent', () => expect(inboxHref('/collections/conflicts/?id=1')).toBe('/collections/conflicts/?id=1'));
});
