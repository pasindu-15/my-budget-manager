import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { getMeta, resetDb } from '../../src/db/db';
import { FirstLaunch } from '../../src/ui/screens/FirstLaunch';
import { makeNovemberWorkbook } from '../helpers/makeWorkbook';

beforeEach(() => resetDb());

it('imports the owner workbook on first launch', async () => {
  render(<FirstLaunch />);
  const file = new File([await makeNovemberWorkbook()], 'Budget-2026-Nov.xlsx');
  await userEvent.upload(screen.getByLabelText('Import my Excel file'), file);
  expect(await screen.findByText('Imported 28 expenses into November 2026')).toBeInTheDocument();
  expect((await getMeta()).onboarded).toBe(true);
});

it('can start with default categories', async () => {
  render(<FirstLaunch />);
  await userEvent.click(screen.getByRole('button', { name: 'Start with default categories' }));
  await vi.waitFor(async () => expect((await getMeta()).onboarded).toBe(true));
});

