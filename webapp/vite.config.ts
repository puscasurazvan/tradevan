import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The built app is served by the Flask backend (webui/app.py).
// During `npm run dev`, /api calls are proxied to that Flask server.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:5000' },
  },
  build: { outDir: 'dist', emptyOutDir: true },
})
