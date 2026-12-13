import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// The first-use guide stays closed in tests unless a test clears this mark (helpers.tsx).
beforeEach(() => {
  if (typeof window !== 'undefined') window.localStorage.setItem('beetle-design.review.guide', 'seen');
});
