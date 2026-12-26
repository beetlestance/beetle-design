import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import './styles/tokens.css';
import './styles/app.css';
import './styles/controls.css';
import './styles/frame.css';
import './styles/review.css';
import './styles/matrix.css';
import './styles/checks.css';
import './styles/comments.css';
import './styles/guide.css';
import './styles/compare.css';
import './styles/export.css';
import './styles/identity.css';
import './styles/access.css';
import './styles/import.css';
import './styles/help.css';
import './styles/pin-place.css';
import './styles/design.css';
import './styles/directions.css';
import './styles/design-checks.css';
import './styles/design-content.css';
import './styles/break.css';
import './styles/inspect.css';
import './styles/play.css';
import './styles/handoff.css';
import './styles/sides.css';
import './styles/consent.css';
import './styles/review-status.css';
import './styles/review-panel.css';
import './styles/home.css';
import './styles/organisation.css';
import './styles/tree.css';
import './styles/menu.css';
import './styles/message.css';
import './styles/uploads.css';
import './styles/prototype.css';
import { App } from './app/App.js';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
