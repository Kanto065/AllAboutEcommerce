import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, } from "react-router-dom";
import './index.css'
import { Spinner } from './Components/ui';
import router from './Routes/MainRoute';
import AuthProvider from './Providers/AuthProvider';
import { HelmetProvider } from 'react-helmet-async';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
const queryClient = new QueryClient()

// Any image that fails to load (e.g. a lost upload) shows the shop logo instead of a broken icon.
const FALLBACK_IMAGE = '/images/logo&icons/logo.png'
document.addEventListener('error', (e) => {
  const img = e.target
  if (img.tagName === 'IMG' && !img.src.endsWith(encodeURI(FALLBACK_IMAGE))) {
    img.src = FALLBACK_IMAGE
    img.style.objectFit = 'contain'
  }
}, true)

// After a new release an open page may ask for a file that no longer exists: reload once to get the new one.
window.addEventListener('vite:preloadError', () => {
  if (Date.now() - Number(sessionStorage.getItem('reloaded') || 0) < 60000) return
  sessionStorage.setItem('reloaded', Date.now())
  window.location.reload()
})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <HelmetProvider>
        <AuthProvider>
          <div className='bg-page'>
            <RouterProvider router={router} fallbackElement={<Spinner />} />
            <Toaster position="top-center" toastOptions={{ className: "app-toast" }} containerStyle={{ top: "calc(80px + env(safe-area-inset-top))", zIndex: 400 }} />
          </div>
        </AuthProvider>
      </HelmetProvider>
    </QueryClientProvider>
  </React.StrictMode>

)
