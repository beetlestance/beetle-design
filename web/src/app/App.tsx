import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, RouterProvider, useLocation, type RouteObject } from 'react-router-dom';
import { ConsentPage } from '../features/consent/ConsentPage.js';
import { DesignScreen } from '../features/design/DesignScreen.js';
import { Home } from '../features/home/Home.js';
import { Installation } from '../features/installation/Installation.js';
import { RefusedUpload } from '../features/home/RefusedUpload.js';
import { SignInUnavailable } from '../features/home/SignInUnavailable.js';
import { Review } from '../features/review/Review.js';
import { TokensPage } from '../features/tokens/TokensPage.js';
import { NotFound } from './NotFound.js';
import { onSessionEnded } from './account.js';

/** Findings and Coverage became Checks; their addresses keep what the link says. */
function ToChecks() {
  const { search } = useLocation();
  return <Navigate replace to={{ pathname: '../checks', search }} relative="path" />;
}

export const routes: RouteObject[] = [
  { path: '/', element: <Home /> },
  { path: '/projects/:project/review', element: <Review /> },
  { path: '/projects/:project/design', element: <DesignScreen view="matrix" /> },
  { path: '/projects/:project/design/checks', element: <DesignScreen view="checks" /> },
  { path: '/projects/:project/design/findings', element: <ToChecks /> },
  { path: '/projects/:project/design/coverage', element: <ToChecks /> },
  { path: '/projects/:project/design/directions', element: <DesignScreen view="directions" /> },
  { path: '/projects/:project/design/screens/:screen', element: <DesignScreen view="review" /> },
  { path: '/uploads/:upload', element: <RefusedUpload /> },
  { path: '/sign-in/unavailable', element: <SignInUnavailable /> },
  { path: '/installation', element: <Installation /> },
  { path: '/tokens', element: <TokensPage /> },
  { path: '/consent', element: <ConsentPage /> },
  { path: '*', element: <NotFound /> },
];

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
    </QueryClientProvider>
  );
}
