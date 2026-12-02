import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import App from '../src/App';

it('adds numbers', () => {
  expect(1 + 1).toBe(2);
});

it('renders the app title', () => {
  render(<App />);
  expect(screen.getByText('My Budget')).toBeInTheDocument();
});
