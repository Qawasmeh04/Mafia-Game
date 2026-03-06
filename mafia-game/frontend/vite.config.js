import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy REST and WS calls to the FastAPI backend in development
    proxy: {
      '/game': {
        target:    'http://localhost:8000',
        changeOrigin: true,
      },
      '/ws': {
        target:    'ws://localhost:8000',
        ws:        true,
        changeOrigin: true,
      },
    },
  },
})
