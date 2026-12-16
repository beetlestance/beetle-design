/* global document, localStorage */
// The reviewer's theme choice, applied before the first paint so the page never flashes the
// other theme. A separate file because the CSP allows no inline script. No choice: the system's.
try {
  const theme = localStorage.getItem('beetle-design.theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // Storage is off: follow the system.
}
