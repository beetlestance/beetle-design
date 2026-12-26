import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createBrowserRouter,
  matchPath,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
  type RouteObject,
} from 'react-router-dom';
import { NoAccess } from '../components/NoAccess.js';
import { TooSmall, useTooSmall } from '../components/TooSmall.js';
import { UpgradeNotice } from '../components/UpgradeNotice.js';
import { ConsentPage } from '../features/consent/ConsentPage.js';
import { OldDirections } from '../features/directions/OldDirections.js';
import { DesignScreen } from '../features/design/DesignScreen.js';
import { Home } from '../features/home/Home.js';
import { FlowScreen, flowPath } from '../features/prototype/FlowScreen.js';
import { Installation } from '../features/installation/Installation.js';
import { OrganisationPage } from '../features/organisation/OrganisationPage.js';
import { RefusedUpload } from '../features/home/RefusedUpload.js';
import { Uploads } from '../features/home/upload/Uploads.js';
import { SignInUnavailable } from '../features/home/SignInUnavailable.js';
import { PinchGuard } from '../features/review/PinchGuard.js';
import { Review } from '../features/review/Review.js';
import { TokensPage } from '../features/tokens/TokensPage.js';
import { NotFound } from './NotFound.js';
import { onSessionEnded, useAccount } from './account.js';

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
  const state = params.get('state');
  if (state !== null) at.set('state', state);
  return `${flowPath(playing.project, flow)}?${at.toString()}`;
}

/** Whoever has no role yet sees that and nothing else, at any address. A window too small for the
    app says so instead of it, but for consent and a flow's prototype: and whoever is not signed in
    gets the sign-in card. */
function Gate() {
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
          <Outlet />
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
      { path: '/projects/:project/design', element: <DesignScreen view="matrix" /> },
      { path: '/projects/:project/design/checks', element: <DesignScreen view="checks" /> },
      { path: '/projects/:project/design/screens/:screen', element: <DesignScreen view="review" /> },
    ],
  },
  { path: '/projects/:project/design/findings', element: <ToChecks /> },
  { path: '/projects/:project/design/coverage', element: <ToChecks /> },
  { path: '/projects/:project/design/directions', element: <OldDirections /> },
  { path: '/projects/:project/design/screens/:screen', element: <DesignScreen view="review" /> },
  { path: FLOWS, element: <FlowScreen /> },
  { path: '/uploads/:upload', element: <RefusedUpload /> },
  { path: '/sign-in/unavailable', element: <SignInUnavailable /> },
  { path: '/installation', element: <Installation /> },
  { path: '/organisations/:organisation', element: <OrganisationPage /> },
  { path: '/tokens', element: <TokensPage /> },
  { path: '/consent', element: <ConsentPage /> },
  { path: '*', element: <NotFound /> },
];

export const routes: RouteObject[] = [{ element: <Gate />, children: pages }];

export function makeQueryClient(): QueryClient {
  // One retry, then the page says the installation is not answering and offers Retry.
  return new QueryClient({
    queryCache: new QueryCache({ onError: onSessionEnded }),
    defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 5_000 } },
  });
}

export function App({ client = makeQueryClient() }: { client?: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <RouterProvider router={createBrowserRouter(routes)} />
      <UpgradeNotice />
    </QueryClientProvider>
  );
}
