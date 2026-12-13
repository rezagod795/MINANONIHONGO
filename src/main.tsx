import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const App = lazy(() => import('./App.tsx'));
const AdminApp = lazy(() => import('./AdminApp.tsx'));

const isAdminRoute =
  typeof window !== 'undefined' &&
  (window.location.pathname === '/admin' ||
    window.location.pathname.startsWith('/admin/') ||
    new URLSearchParams(window.location.search).get('admin') === '1');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm font-medium">
          Memuat aplikasi...
        </div>
      }
    >
      {isAdminRoute ? <AdminApp /> : <App />}
    </Suspense>
  </StrictMode>,
);
