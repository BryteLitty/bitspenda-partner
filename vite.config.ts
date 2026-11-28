import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // A deploy build without an API URL would ship a bundle that can't reach the backend.
  if (mode === 'production' && process.env.VERCEL && !env.VITE_API_URL) {
    throw new Error('VITE_API_URL must be set for deploy builds')
  }
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      port: 5174,
    },
  }
})
