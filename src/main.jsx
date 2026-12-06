import '@fontsource-variable/readex-pro'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/pages.css'
import './lib/install' // يلتقط حدث "ثبّت التطبيق" مبكراً قبل ما React يشتغل
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import App from './App'
import { persistOptions, queryClient } from './lib/query'
import { ThemeProvider } from './lib/theme'
import { initQueue } from './lib/queue'

initQueue()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </PersistQueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
