import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],
  server: {
    // La API (Spring Boot) no tiene CORS: en desarrollo, Vite le reenvia las peticiones a /api
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
})
