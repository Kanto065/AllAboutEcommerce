import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider, } from "react-router-dom";
import './index.css'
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

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <HelmetProvider>
        <AuthProvider>
          <div className='bg-white'>
            <RouterProvider router={router} />
            <Toaster position="top-center" containerStyle={{ top: "calc(80px + env(safe-area-inset-top))", zIndex: 400 }} />
          </div>
        </AuthProvider>
      </HelmetProvider>
    </QueryClientProvider>
  </React.StrictMode>

)
