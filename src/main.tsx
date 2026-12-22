import ReactDOM from 'react-dom/client';
import React from 'react';
import App from './App';
import './index.css';

const VALID_ACCENTS = new Set(['blue', 'indigo', 'green', 'ocean', 'obsidian']);

// Restore persisted theme before first paint
try {
  const saved = localStorage.getItem('vido_accent');
  document.documentElement.setAttribute(
    'data-accent',
    saved && VALID_ACCENTS.has(saved) ? saved : 'blue'
  );
} catch {
  document.documentElement.setAttribute('data-accent', 'blue');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
