import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// The target LG TV's Chrome 53 webview predates AbortController (added in
// Chrome 66) — motion/react uses it internally, so without this polyfill
// the app throws "AbortController is not defined" on first render.
import 'abortcontroller-polyfill/dist/abortcontroller-polyfill-only'
import './lib/spatialNav'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
