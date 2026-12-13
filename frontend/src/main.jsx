import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import App from './App.jsx';
import './styles/tokens.css';
import './styles/foundation.css';

createRoot(document.getElementById('root')).render(
  <StrictMode><App /></StrictMode>,
);

import './styles/workspace.css';
