import { usePageTitle } from './pageTitle.js';
import { notFound } from './api.js';
import { flowPath } from '../features/prototype/path.js';
import { lazy } from 'react';
import { loadDesignScreen, loadReview } from './workbench.js';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createBrowserRouter,
  matchPath,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
  useRoutes,
  type Location,
  type RouteObject,
} from 'react-router-dom';
import { Held } from '../components/Held.js';
import { Message } from '../components/Message.js';
import { SidePressed } from '../features/sides/pressed.js';
import { NoAccess } from '../components/NoAccess.js';
import { TooSmall, useTooSmall } from '../components/TooSmall.js';
import { UpgradeNotice } from '../components/UpgradeNotice.js';
import { Home } from '../features/home/Home.js';
import { RefusedUpload } from '../features/home/RefusedUpload.js';
import { Uploads } from '../features/home/upload/Uploads.js';
import { SignInUnavailable } from '../features/home/SignInUnavailable.js';
import { PinchGuard } from '../features/review/PinchGuard.js';
import { NotFound } from './NotFound.js';
import { onSessionEnded, useAccount } from './account.js';

const DesignScreen = lazy(() => loadDesignScreen().then((m) => ({ default: m.DesignScreen })));
const Review = lazy(() => loadReview().then((m) => ({ default: m.Review })));
const Installation = lazy(() =>
  import('../features/installation/Installation.js').then((m) => ({ default: m.Installation })),
);
const OrganisationPage = lazy(() =>
  import('../features/organisation/OrganisationPage.js').then((m) => ({ default: m.OrganisationPage })),
);
const TokensPage = lazy(() => import('../features/tokens/TokensPage.js').then((m) => ({ default: m.TokensPage })));
const ConsentPage = lazy(() => import('../features/consent/ConsentPage.js').then((m) => ({ default: m.ConsentPage })));
const ProjectSettings = lazy(() =>
  import('../features/project-settings/ProjectSettings.js').then((m) => ({ default: m.ProjectSettings })),
);
const OldDirections = lazy(() =>
  import('../features/directions/OldDirections.js').then((m) => ({ default: m.OldDirections })),
);
const FlowScreen = lazy(() => import('../features/prototype/FlowScreen.js').then((m) => ({ default: m.FlowScreen })));

/** Findings and Coverage became Checks; their addresses keep what the link says. */
function ToChecks() {
  const { search } = useLocation();
  return <Navigate replace to={{ pathname: '../checks', search }} relative="path" />;
}

const FLOWS = '/projects/:project/design/flows/:flow';

/** Play that came from a flow's link, at its flow's address: what a small window may show. */
function flowOf(pathname: string, search: string): string | undefined {
  const playing = matchPath('/projects/:project/design/screens/:screen', pathname)?.params;
  const params = new URLSearchParams(search);
  const flow = params.get('flow');
  if (!playing?.project || !playing.screen || flow === null || params.get('run') !== '1') return undefined;
  const at = new URLSearchParams({ screen: playing.screen });
  for (const name of ['state', 'as']) {
    const value = params.get(name);
    if (value !== null) at.set(name, value);
  }
  return `${flowPath(playing.project, flow)}?${at.toString()}`;
}

const WORKBENCH = /^\/projects\/([^/]+)\/(review|design(?!\/(?:directions|flows|findings|coverage)))(?=\/|$)/;

/** Home, and each side of each project: what one of them shows stays until the next has drawn. */
function pageId({ pathname }: Location): string {
  if (pathname === '/') return 'home';
  const side = WORKBENCH.exec(pathname);
  return side ? `${side[2]}:${side[1]}` : 'page';
}

const holds = (from: string, to: string) => from !== 'page' && to !== 'page';
/** A project opens to the right of Home; its two sides stand in one place. */
const placeOf = (id: string) => (id === 'home' ? 0 : 1);
const projectOf = (id: string) => id.slice(id.indexOf(':') + 1);
/** Home, and the other side of the project that is open. */
const keeps = (id: string, shown: string) => id === 'home' || (shown !== 'home' && projectOf(id) === projectOf(shown));

function Pages({ location }: { location: Location }) {
  return useRoutes(pages, location);
}

/** Whoever has no role yet sees that and nothing else, at any address. A window too small for the
    app says so instead of it, but for consent and a flow's prototype: and whoever is not signed in
    gets the sign-in card. */
function Gate() {
  usePageTitle();
  const session = useAccount().data;
  const small = useTooSmall();
  const { pathname, search } = useLocation();
  if (session?.role === 'none') return <NoAccess account={session.account} />;
  const flow = small && session !== undefined ? flowOf(pathname, search) : undefined;
  if (flow !== undefined) return <Navigate replace to={flow} />;
  const held = small && session !== undefined && pathname !== '/consent' && !matchPath(FLOWS, pathname);
  // The page is kept, so that what was typed is there when the window is wider again.
  return (
    <>
      <div className="gate" hidden={held}>
        <Uploads>
          <Held
            id={pageId}
            {...{ holds, keeps }}
            order={placeOf}
            chosen={SidePressed}
            fallback={<main role="status">Opening…</main>}
          >
            {(location) => <Pages location={location} />}
          </Held>
        </Uploads>
      </div>
      {held && <TooSmall />}
    </>
  );
}

const pages: RouteObject[] = [
  { path: '/', element: <Home /> },
  {
    // Every workbench view: a pinch over it never zooms the browser page.
    element: (
      <PinchGuard>
        <Outlet />
      </PinchGuard>
    ),
    children: [
      { path: '/projects/:project/review', element: <Review /> },
      // Its three views, which DesignScreen tells apart.
      { path: '/projects/:project/design/*', element: <DesignScreen /> },
    ],
  },
  { path: '/projects/:project/design/findings', element: <ToChecks /> },
  { path: '/projects/:project/design/coverage', element: <ToChecks /> },
  { path: '/projects/:project/design/directions', element: <OldDirections /> },
  { path: '/projects/:project/settings', element: <ProjectSettings /> },
  { path: FLOWS, element: <FlowScreen /> },
  { path: '/uploads/:upload', element: <RefusedUpload /> },
  { path: '/sign-in/unavailable', element: <SignInUnavailable /> },
  { path: '/installation', element: <Installation /> },
  { path: '/organisations/:organisation', element: <OrganisationPage /> },
  { path: '/tokens', element: <TokensPage /> },
  { path: '/consent', element: <ConsentPage /> },
  { path: '*', element: <NotFound /> },
];

function PageError() {
  return (
    <main className="page">
      <Message
        role="alert"
        level={1}
        title="This page could not open"
        actions={
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Reload
          </button>
        }
      />
    </main>
  );
}

// The pages are drawn by the gate, which may draw two addresses at once (components/Held.tsx).
export const routes: RouteObject[] = [
  { element: <Gate />, errorElement: <PageError />, children: [{ path: '*', element: null }] },
];

export function makeQueryClient(): QueryClient {
  // One retry, then the page says the installation is not answering and offers Retry. What is not
  // found is said at once and not asked again, nor when the window is seen or the network returns.
  const queryCache = new QueryCache({ onError: onSessionEnded });
  // Keep a short back-navigation history. Do not evict a mounted or still fetching query.
  const inactive = new Set<Parameters<typeof queryCache.remove>[0]>();
  queryCache.subscribe(({ type, query }) => {
    const family = query.queryKey[0];
    if (
      family !== 'design-files' &&
      family !== 'direction-files' &&
      family !== 'revision' &&
      family !== 'design-preview'
    )
      return;
    if (type === 'removed' || type === 'observerAdded') {
      inactive.delete(query);
      return;
    }
    if (type !== 'observerRemoved' || query.getObserversCount() !== 0) return;
    inactive.add(query);
    queueMicrotask(() => {
      for (const old of inactive) {
        if (inactive.size <= 2) break;
        if (old.getObserversCount() === 0 && old.state.fetchStatus === 'idle') queryCache.remove(old);
      }
    });
  });
  return new QueryClient({
    queryCache,
    defaultOptions: {
      queries: {
        retry: (failures, error) => failures < 1 && !notFound(error),
        refetchOnWindowFocus: (query) => !notFound(query.state.error),
        refetchOnReconnect: (query) => !notFound(query.state.error),
        staleTime: 5_000,
      },
    },
  });
}

export function App({ client = makeQueryClient() }: { client?: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      {/* A new address is drawn at once: what waits for a view is components/Held.tsx. */}
      <RouterProvider router={createBrowserRouter(routes)} useTransitions={false} />
      <UpgradeNotice />
    </QueryClientProvider>
  );
}
