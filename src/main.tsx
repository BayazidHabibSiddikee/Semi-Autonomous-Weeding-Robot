import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { PlayerLanguageProvider } from './i18n/PlayerLanguage';
import './index.css';
import { initializeGoogleMessaging } from './services/googleMessagingBootstrap';

initializeGoogleMessaging();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PlayerLanguageProvider><App /></PlayerLanguageProvider>
  </React.StrictMode>
);
