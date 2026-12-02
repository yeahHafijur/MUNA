import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { queryClient, publicPersister, shouldPersistQuery } from './utils/queryClient';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "739956516947-brhvingmj39r4ttur0rj1bvd354hmus9.apps.googleusercontent.com";

if ('serviceWorker' in navigator) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW();
  }).catch(() => {});
}

createRoot(document.getElementById('root')).render(
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <AuthProvider>
        <CartProvider>
          <PersistQueryClientProvider
            client={queryClient}
            persistOptions={{ persister: publicPersister, buster: 'public-v1', dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery } }}
          >
            <App />
          </PersistQueryClientProvider>
        </CartProvider>
      </AuthProvider>
    </GoogleOAuthProvider>,
)
