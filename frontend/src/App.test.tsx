import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import App from './App';
import { renderWithProviders } from './test/renderWithProviders';

describe('App', () => {
  it('renders at /login under the test providers', () => {
    renderWithProviders(<App />, { route: '/login' });

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });
});

describe('test setup', () => {
  it('provides HTMLDialogElement showModal and close', () => {
    expect(typeof HTMLDialogElement.prototype.showModal).toBe('function');
    expect(typeof HTMLDialogElement.prototype.close).toBe('function');
  });
});
