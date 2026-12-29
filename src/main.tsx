import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import './styles.css';
import './styles-pages.css';
import './styles-game.css';
import './styles-club.css';
import './styles-match.css';
import './styles-responsive.css';
import './styles-glass.css';
import './styles-console.css';
import './styles-international.css';
import './styles-draft.css';
import App from './App';
import { LiveDataProvider } from './components/LiveData';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LiveDataProvider>
      <App />
    </LiveDataProvider>
  </StrictMode>,
);
