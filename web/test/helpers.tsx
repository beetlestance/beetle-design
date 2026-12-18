import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Home } from '../src/features/home/Home.js';

export function renderHome(at = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <Home />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/* A fetch stand-in that answers by method and path, so tests do not depend on call order. */
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

export type Handler = (init: RequestInit) => Response | Promise<Response>;

/** Routes are keyed "GET /api/v1/projects"; a route given as a list answers each call with the
    next item and repeats the last. An unknown route rejects as a network failure would. */
export function mockApi(routes: Record<string, Handler | Handler[]>) {
  const used = new Map<string, number>();
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
    const key = `${init.method ?? 'GET'} ${String(input)}`;
    const route = routes[key];
    if (!route) throw new TypeError(`Failed to fetch ${key}`);
    if (!Array.isArray(route)) return route(init);
    const index = used.get(key) ?? 0;
    used.set(key, index + 1);
    return (route[Math.min(index, route.length - 1)] as Handler)(init);
  });
}

export const noActivity: Handler = () => json({ uploads: [], total: 0 });

/** The first-use guide's mark in this browser. Tests start with it set, so the guide stays
    closed unless a test clears it to see the guide. */
export const GUIDE_SEEN = ['beetle-design.review.guide', 'seen'] as const;

/** Empties the browser's storage between tests, keeping the guide closed. */
export function resetStorage() {
  localStorage.clear();
  localStorage.setItem(...GUIDE_SEEN);
}

/** A control's text while Show labels is off: without its short label (`.short-label`, hidden by CSS). */
export function textWithoutLabel(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  for (const label of copy.querySelectorAll('.short-label')) label.remove();
  return copy.textContent ?? '';
}
