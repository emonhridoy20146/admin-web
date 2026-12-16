import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ConfirmTypeDialog } from '../confirm-type-dialog';

afterEach(cleanup);

const dialog = (ready?: boolean) => (
  <ConfirmTypeDialog open onOpenChange={() => undefined} title="Delete?" word="DELETE 2026-11" exact confirmLabel="Delete 5" onConfirm={vi.fn().mockResolvedValue(undefined)} ready={ready} />
);

describe('ConfirmTypeDialog', () => {
  it('offers the action once the exact word is typed', () => {
    render(dialog());
    const btn = screen.getByRole('button', { name: 'Delete 5' });
    expect(btn).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'DELETE 2026-11' } });
    expect(btn).toBeEnabled();
  });
  it('keeps it off while a second acknowledgement is missing, even with the word typed', () => {
    render(dialog(false));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'DELETE 2026-11' } });
    expect(screen.getByRole('button', { name: 'Delete 5' })).toBeDisabled();
  });
});
