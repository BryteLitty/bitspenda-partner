import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppToaster } from './components/shared/AppToaster';
import { StepUpDialog } from './components/shared/StepUpDialog';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <AppToaster />
    <StepUpDialog />
  </React.StrictMode>
);
