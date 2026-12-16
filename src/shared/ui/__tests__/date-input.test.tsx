import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DateInput, parseDmy, toDmy } from '../date-input';

afterEach(cleanup);

describe('parseDmy', () => {
  it('reads day first', () => {
    expect(parseDmy('15/11/2026')).toBe('2026-11-15');
    expect(parseDmy('5-1-2026')).toBe('2026-01-05');
    expect(parseDmy('05.01.2026')).toBe('2026-01-05');
    expect(parseDmy('১৫/১১/২০২৬')).toBe('2026-11-15');
  });
  it('accepts ISO', () => expect(parseDmy('2026-11-15')).toBe('2026-11-15'));
  it('rejects impossible or partial dates', () => {
    expect(parseDmy('31/02/2026')).toBeNull();
    expect(parseDmy('13/13/2026')).toBeNull();
    expect(parseDmy('15/11')).toBeNull();
    expect(parseDmy('')).toBeNull();
  });
});

describe('toDmy', () => {
  it('formats day/month/year', () => {
    expect(toDmy('2026-11-05', false)).toBe('05/11/2026');
    expect(toDmy('2026-11-05', true)).toBe('০৫/১১/২০২৬');
    expect(toDmy('', false)).toBe('');
  });
});

describe('DateInput', () => {
  it('shows the value day first and emits ISO when a valid date is typed', () => {
    const onChange = vi.fn();
    render(<DateInput aria-label="Date" value="2026-11-05" onChange={onChange} />);
    const box = screen.getByLabelText('Date') as HTMLInputElement;
    expect(box.value).toMatch(/^(05\/11\/2026|০৫\/১১\/২০২৬)$/);
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '20/11/2026' } });
    expect(onChange).toHaveBeenLastCalledWith({ target: { value: '2026-11-20' } });
  });
  it('passes on an out-of-range date for the form to explain, and marks the box invalid', () => {
    const onChange = vi.fn();
    render(<DateInput aria-label="Date" value="" max="2026-11-10" onChange={onChange} />);
    const box = screen.getByLabelText('Date');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '20/11/2026' } });
    expect(onChange).toHaveBeenLastCalledWith({ target: { value: '2026-11-20' } });
    expect(box).toHaveAttribute('aria-invalid', 'true');
  });
});
