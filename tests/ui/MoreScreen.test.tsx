import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { resetDb } from '../../src/db/db';
import { loadMonthView } from '../../src/db/months';
import { BackupBanner } from '../../src/ui/components/BackupBanner';
import { MoreScreen } from '../../src/ui/screens/MoreScreen';
import { seedOracle } from '../helpers/seed';

beforeEach(async () => {
  await resetDb();
  await seedOracle('2026-11');
});

it('refuses an invalid backup and keeps data', async () => {
  render(<MoreScreen monthId="2026-11" onClose={() => {}} />);
  await userEvent.upload(screen.getByLabelText('Restore from backup'), new File(['not json'], 'x.json'));
  expect(screen.getByText('This replaces ALL data in the app. Continue?')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Replace all data' }));
  expect(await screen.findByText("This isn't a valid backup file.")).toBeInTheDocument();
  expect((await loadMonthView('2026-11'))!.result).toBe(24525);
});

it('shows the backup reminder until dismissed', async () => {
  render(<BackupBanner />);
  expect(await screen.findByText("It's been a while since your last backup.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss backup reminder' }));
  await vi.waitFor(() => expect(screen.queryByText("It's been a while since your last backup.")).not.toBeInTheDocument());
});
