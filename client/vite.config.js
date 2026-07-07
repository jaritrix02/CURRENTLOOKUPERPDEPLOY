import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'

const projectRoot = fs.realpathSync.native(process.cwd())

export default defineConfig({
  root: projectRoot,
  plugins: [react()],
  base: '/',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-router-dom', 'react-redux', '@reduxjs/toolkit'],
          forms: ['react-hook-form', '@hookform/resolvers', 'yup'],
          charts: ['recharts'],
          realtime: ['socket.io-client']
        }
      }
    }
  },
  server: {
    port: 5173,
    host: true, // Listen on all local IPs
    strictPort: true,
    allowedHosts: true, 
    proxy: {
      '/api': { 
        target: 'http://127.0.0.1:5001', 
        changeOrigin: true,
        secure: false
      },
      '/uploads': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
        secure: false
      },
      '/socket.io': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
        secure: false,
        ws: true
      }
    }
  }
})
