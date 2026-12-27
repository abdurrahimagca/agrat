import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { Tooltip } from '@base-ui/react/tooltip'
import '@fontsource-variable/geist'
import '@fontsource-variable/literata'
import '@agrat/tokens/tokens.css'
import './base.css'
import '@/i18n'
import { router } from './router'

// The API may be on this machine, so try it even if the browser says it's offline.
const client = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always' },
    // What was sent includes secrets, so don't keep it around.
    mutations: { networkMode: 'always', gcTime: 0 },
  },
})
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <Tooltip.Provider>
        <RouterProvider router={router} />
      </Tooltip.Provider>
    </QueryClientProvider>
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').catch(() => {
    console.warn('Offline startup is unavailable in this browser.')
  })
}
