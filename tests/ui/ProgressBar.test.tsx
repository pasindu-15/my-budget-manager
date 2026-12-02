import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { progress } from '../../src/domain/calc';
import { ProgressBar } from '../../src/ui/components/ProgressBar';

it('is green with a percentage under the limit', () => {
  render(<ProgressBar progress={progress(31200, 35000)} />);
  const bar = screen.getByRole('progressbar');
  expect(bar).toHaveAttribute('data-over', 'false');
  expect(bar).toHaveClass('bar--ok');
  expect(screen.getByText('89%')).toBeInTheDocument();
});

it('is red and full when over the limit', () => {
  render(<ProgressBar progress={progress(36570, 8000)} />);
  const bar = screen.getByRole('progressbar');
  expect(bar).toHaveAttribute('data-over', 'true');
  expect(bar).toHaveClass('bar--over');
  expect(screen.getByText('457%')).toBeInTheDocument();
  expect(bar.querySelector('.bar__fill')).toHaveStyle({ width: '100%' });
});

it('shows a dash for a zero limit with nothing spent and Over when spent', () => {
  const { rerender } = render(<ProgressBar progress={progress(0, 0)} />);
  expect(screen.getByText('—')).toBeInTheDocument();
  rerender(<ProgressBar progress={progress(5, 0)} />);
  expect(screen.getByText('Over')).toBeInTheDocument();
});
