import { render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { ErrorBoundary } from '@/components/ErrorBoundary';

function ThrowingChild(): JSX.Element {
  throw new Error('render boom');
}

describe('ErrorBoundary', () => {
  test('renders fallback UI when child throws during render', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <ErrorBoundary>
          <ThrowingChild />
        </ErrorBoundary>
      );
      expect(screen.getByText('Terjadi kesalahan tampilan')).toBeInTheDocument();
    } finally {
      errSpy.mockRestore();
    }
  });
});
