import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __kararDeferredPrompt?: Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
    };
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__kararDeferredPrompt = e as Window['__kararDeferredPrompt'];
  window.dispatchEvent(new Event('karar:pwa-prompt-ready'));
});

window.addEventListener('appinstalled', () => {
  window.__kararDeferredPrompt = undefined;
  window.dispatchEvent(new Event('karar:pwa-installed'));
});

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(<App />);
