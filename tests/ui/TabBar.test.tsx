import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TabBar } from '../../src/ui/components/TabBar';

it('puts Add expense in the bottom bar between the tabs', async () => {
  const onAdd = vi.fn();
  render(<TabBar tab="month" onChange={() => {}} onAdd={onAdd} />);
  const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
  expect(names).toEqual(['Month', 'Summary', 'Add expense', 'Year', 'Manage']);
  await userEvent.click(screen.getByRole('button', { name: 'Add expense' }));
  expect(onAdd).toHaveBeenCalled();
});
