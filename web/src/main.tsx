import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import './styles/design/tokens.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/controls.css';
import './styles/frame.css';
import './styles/review.css';
import './styles/guide.css';
import './styles/help.css';
import './styles/identity.css';
import './styles/access.css';
import './styles/import.css';
import './styles/home.css';
import './styles/organisation.css';
import './styles/tree.css';
import './styles/menu.css';
import './styles/message.css';
import './styles/uploads.css';
import './styles/styles-in-use.css';
import './styles/motion.css';
import { App } from './app/App.js';
import { MotionRoot } from './components/motion.js';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');
createRoot(root).render(
  <StrictMode>
    <MotionRoot>
      <App />
    </MotionRoot>
  </StrictMode>,
);
