import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import legacy from '@vitejs/plugin-legacy'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths — the webOS app host serves index.html from its
  // own app-local root, not a domain root, so absolute "/assets/..." URLs
  // would 404 on-device even though they work fine from the Vite dev server.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    // The target LG TV's webview reports Chrome/53 (2016) via its user
    // agent — genuinely too old to support `<script type="module">`
    // (needs Chrome 61+), so it silently skips the normal build's script
    // tag entirely (no error, nothing renders). This emits an additional
    // down-leveled + polyfilled bundle, loaded via <script nomodule>,
    // which is what actually runs on-device; modern browsers still get
    // the regular module bundle.
    legacy({ targets: ['chrome >= 53'] }),
  ],
})
