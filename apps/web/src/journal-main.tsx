import React from 'react';
import { createRoot } from 'react-dom/client';
import { JournalApp } from './JournalApp';
import './reference-flow/reference-flow.css';
import './live-journal.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <JournalApp />
  </React.StrictMode>,
);
