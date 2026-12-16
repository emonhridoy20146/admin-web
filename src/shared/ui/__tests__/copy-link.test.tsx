import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

let query = '';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(query) }));
const { CopyLinkButton } = await import('../copy-link');

afterEach(() => { cleanup(); query = ''; });

describe('CopyLinkButton', () => {
  it('is hidden on a page without filters', () => {
    const { container } = render(<CopyLinkButton />);
    expect(container).toBeEmptyDOMElement();
  });
  it('copies the whole address of a filtered view', async () => {
    query = 'status=open&from=2026-12-01';
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<CopyLinkButton />);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    expect(writeText).toHaveBeenCalledWith(window.location.href);
    expect(screen.getByRole('status').textContent).not.toBe('');
  });
});
