import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import App from './App';
import { ThemeProvider } from './app/ThemeProvider';
import { TooltipProvider } from './components/ui/tooltip';
import { GoogleDriveSyncProvider } from './features/sync/GoogleDriveSyncProvider';
import './styles/globals.css';

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    void navigator.serviceWorker.getRegistration().then((reg) => {
      void reg?.update();
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <GoogleDriveSyncProvider>
        <TooltipProvider delayDuration={300}>
          <App />
          <Toaster richColors position="bottom-right" />
        </TooltipProvider>
      </GoogleDriveSyncProvider>
    </ThemeProvider>
  </StrictMode>,
);
