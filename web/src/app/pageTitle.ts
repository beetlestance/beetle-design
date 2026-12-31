import { useEffect } from 'react';
import { matchPath, useLocation } from 'react-router-dom';

/** Describe the active route, even when a previous screen stays mounted. Keep project data,
    tokens and consent parameters out of the browser's title and history. */
const pages = new Map([
  ['/', 'Projects'],
  ['/installation', 'Installation'],
  ['/organisations/:organisation', 'Organisation'],
  ['/projects/:project/settings', 'Project settings'],
  ['/projects/:project/design/flows/:flow', 'Prototype'],
  ['/projects/:project/design/screens/:screen?', 'Review · Design'],
  ['/projects/:project/design/checks', 'Checks · Design'],
  ['/projects/:project/design', 'Matrix · Design'],
  ['/uploads/:upload', 'Upload details'],
  ['/sign-in/unavailable', 'Sign-in unavailable'],
  ['/tokens', 'Tokens'],
  ['/consent', 'Authorise access'],
]);

function title(pathname: string, search: string) {
  if (matchPath('/projects/:project/review', pathname)) {
    const view = new URLSearchParams(search).get('view') ?? '';
    if (['checks', 'coverage', 'findings'].includes(view)) return 'Checks · Screenshots';
    return view === 'matrix' ? 'Matrix · Screenshots' : 'Review · Screenshots';
  }
  for (const [pattern, label] of pages) if (matchPath(pattern, pathname)) return label;
  return 'Page not found';
}

export function usePageTitle() {
  const { pathname, search } = useLocation();
  const label = title(pathname, search);
  useEffect(() => {
    document.title = `${label} · Beetle Design`;
  }, [label]);
}
