import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
    sourcemap: false,
  },
  build: {
    sourcemap: false,
    minify: 'terser',
    outDir: 'dist',
  },
  esbuild: {
    logLevel: 'error',
    sourcemap: false,
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx'],
  },
  optimizeDeps: {
    esbuildOptions: {
      sourcemap: false,
    },
  },
})

