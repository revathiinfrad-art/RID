import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Suppress noisy Vite connection logs in the console
if (typeof window !== 'undefined') {
  const originalDebug = console.debug;
  console.debug = (...args) => {
    if (typeof args[0] === 'string' && (args[0].includes('[vite]') || args[0].includes('connected'))) {
      return;
    }
    originalDebug(...args);
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
