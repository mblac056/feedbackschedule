import { Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import PersistFailureBanner from './components/PersistFailureBanner';
import { SettingsProvider } from './contexts';
import PWAUpdatePrompt from './components/PWAUpdatePrompt';
import GoogleAnalytics from './components/GoogleAnalytics';
import HomePage from './pages/HomePage';
import PublishedFlowPage from './pages/PublishedFlowPage';
import PublishedHubPage from './pages/PublishedHubPage';
import PublishedPersonPage from './pages/PublishedPersonPage';
import { FLOW_DOCUMENT_SLUG } from './utils/personSlugs';
import { lazyWithReload } from './utils/lazyWithReload';

// Editor-side pages load on demand so public schedule viewers never download
// the editor or the PDF libraries.
const CreatePage = lazyWithReload(() => import('./pages/CreatePage'));
const AdminGuidePage = lazyWithReload(() => import('./pages/AdminGuidePage'));
const PreviewHubPage = lazyWithReload(() => import('./pages/PreviewHubPage'));
const PreviewFlowPage = lazyWithReload(() => import('./pages/PreviewFlowPage'));
const PreviewPersonPage = lazyWithReload(() => import('./pages/PreviewPersonPage'));

function RouteLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-950 text-sm text-gray-500 dark:text-gray-400">
      Loading…
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GoogleAnalytics />
      <PersistFailureBanner />
      <PWAUpdatePrompt />
      <Suspense fallback={<RouteLoading />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/create"
            element={
              <SettingsProvider>
                <CreatePage />
              </SettingsProvider>
            }
          />
          <Route path="/admin-guide" element={<AdminGuidePage />} />
          <Route path="/preview" element={<PreviewHubPage />} />
          <Route path={`/preview/${FLOW_DOCUMENT_SLUG}`} element={<PreviewFlowPage />} />
          <Route path="/preview/:personSlug" element={<PreviewPersonPage />} />
          <Route path="/:code" element={<PublishedHubPage />} />
          <Route path={`/:code/${FLOW_DOCUMENT_SLUG}`} element={<PublishedFlowPage />} />
          <Route path="/:code/:personSlug" element={<PublishedPersonPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
