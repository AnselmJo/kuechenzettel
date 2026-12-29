import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwind()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', changeOrigin: true, headers: { origin: 'http://127.0.0.1:8787' } }, '/live': { target: 'http://127.0.0.1:8787', ws: true, changeOrigin: true, rewriteWsOrigin: true } } },
  test: { include: ['test/**/*.test.ts'] },
})
