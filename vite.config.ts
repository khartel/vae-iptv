import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import legacy from '@vitejs/plugin-legacy'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths — the webOS app host serves index.html from its
  // own app-local root, not a domain root, so absolute "/assets/..." URLs
  // would 404 on-device even though they work fine from the Vite dev server.
  base: './',
  plugins: [
    react(),
    // Tailwind's CSS itself is now handled by postcss.config.js (see there
    // for why: @tailwindcss/vite bypasses PostCSS entirely, which would
    // skip the cascade-layers/oklch down-leveling this TV's browser needs).
    // The legacy JS plugin below is unrelated — it targets the same TV but
    // for JS module support, not CSS.
    legacy({ targets: ['chrome >= 53'] }),
  ],
})
