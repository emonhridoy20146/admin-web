import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { initI18n } from '@/shared/i18n';
import en from '../../i18n/common.en.json';
import { geoReasonKey, hasNoLocation, NoLocationBadge, NoLocationNote } from '../no-location';

/** FR-W-080 (contract 1.58.0, field-api FR-LOC-018): promises and prospects made in the app without a location. */
beforeAll(() => {
  initI18n({}, 'en');
});
afterEach(cleanup);

describe('no location', () => {
  it('reads the flag and maps the reason; an unknown or missing reason is "no reason"', () => {
    expect(hasNoLocation(['no_location'])).toBe(true);
    expect(hasNoLocation(['mock_location'])).toBe(false);
    expect(hasNoLocation(undefined)).toBe(false);
    expect(geoReasonKey('location_off')).toBe('location_off');
    expect(geoReasonKey(null)).toBe('not_reported');
    expect(geoReasonKey('banana')).toBe('not_reported');
  });

  it('badge: colour + icon + label, the reason as its title; nothing without the flag', () => {
    const { rerender } = render(<NoLocationBadge flags={['no_location']} reason="permission_denied" />);
    const b = screen.getByTestId('no-location');
    expect(b).toHaveTextContent(en.flags.no_location);
    expect(b.querySelector('svg')).not.toBeNull();
    expect(b).toHaveAttribute('title', `No location: ${en.geoReason.permission_denied}`);
    rerender(<NoLocationBadge flags={[]} reason="permission_denied" />);
    expect(screen.queryByTestId('no-location')).toBeNull();
  });

  it('drawer note says why and that the record was kept', () => {
    render(<NoLocationNote flags={['no_location']} reason={null} />);
    const n = screen.getByTestId('no-location-note');
    expect(n).toHaveAttribute('data-reason', 'not_reported');
    expect(n).toHaveTextContent(`No location: ${en.geoReason.not_reported}`);
    expect(n).toHaveTextContent(en.noLocation.help);
  });
});
