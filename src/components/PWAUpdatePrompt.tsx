import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react'
import { hasEditorData, isEditorPath } from '../utils/serviceWorkerScope';

/**
 * The service worker exists for offline editing, so only editor routes
 * register it. Public viewers can't read a schedule offline anyway (the API
 * is network-only) and shouldn't precache the whole editor in the background.
 */
export default function PWAUpdatePrompt() {
  const location = useLocation();
  return isEditorPath(location.pathname) ? <EditorServiceWorker /> : <RetireViewerServiceWorker />;
}

function EditorServiceWorker() {
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered() {
      /* registered */
    },
    onRegisterError(error: Error) {
      if (import.meta.env.DEV) {
        console.error('SW registration error', error);
      }
    },
  })

  const [showUpdatePrompt, setShowUpdatePrompt] = useState(false)

  useEffect(() => {
    if (needRefresh) setShowUpdatePrompt(true);
  }, [needRefresh])

  if (!showUpdatePrompt && !offlineReady) {
    return null
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm">
      {offlineReady && (
        <div className="bg-green-500 text-white px-4 py-3 rounded-lg shadow-lg mb-2">
          <p className="text-sm font-medium">App ready to work offline</p>
        </div>
      )}
      
      {showUpdatePrompt && (
        <div className="bg-blue-500 text-white px-4 py-3 rounded-lg shadow-lg">
          <p className="text-sm font-medium mb-2">New version available!</p>
          <div className="flex gap-2">
            <button
              onClick={() => {
                updateServiceWorker(true)
                setShowUpdatePrompt(false)
              }}
              className="bg-white text-blue-500 px-3 py-1 rounded text-sm font-medium hover:bg-blue-50 transition-colors"
            >
              Update
            </button>
            <button
              onClick={() => {
                setShowUpdatePrompt(false)
                setNeedRefresh(false)
              }}
              className="bg-blue-600 text-white px-3 py-1 rounded text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Later
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Earlier versions registered the service worker on public pages too. Remove
 * it, and its caches, for viewers who have never used the editor. Admins keep
 * theirs for offline editing.
 */
function RetireViewerServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || hasEditorData()) return;
    void (async () => {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        if (registrations.length === 0) return;
        await Promise.all(registrations.map((registration) => registration.unregister()));
        if ('caches' in window) {
          const names = await caches.keys();
          await Promise.all(
            names
              .filter((name) => name.startsWith('workbox-') || name.endsWith('-fonts-cache'))
              .map((name) => caches.delete(name))
          );
        }
      } catch {
        // Best effort: a leftover service worker is harmless.
      }
    })();
  }, []);
  return null;
}
