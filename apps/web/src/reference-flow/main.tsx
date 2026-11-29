import React from 'react';
import { createRoot } from 'react-dom/client';
import { ReferenceFlow } from './ReferenceFlow';
import './reference-flow.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ReferenceFlow />
  </React.StrictMode>,
);
