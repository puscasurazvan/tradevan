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
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // split heavy, rarely-changing vendor code into its own long-cached
        // chunks so app-code deploys don't force a re-download
        manualChunks: (id: string) => {
          if (id.includes('lightweight-charts')) return 'charts'
          if (/node_modules\/(react|react-dom|react-router)/.test(id)) {
            return 'react'
          }
          return undefined
        },
      },
    },
  },
})
