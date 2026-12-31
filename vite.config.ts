import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Modulo virtual 'virtual:public-logos' con los nombres de las imagenes de public/logos (mercadona.png...). Asi la web
 * sabe que logos hay sin pedirlos uno a uno. En desarrollo, añadir o quitar una imagen recarga la pagina.
 */
function publicLogos(): Plugin {
  const id = 'virtual:public-logos'
  const resolvedId = '\0' + id
  const dir = path.resolve('public/logos')
  return {
    name: 'public-logos',
    resolveId: (source) => (source === id ? resolvedId : undefined),
    load(moduleId) {
      if (moduleId !== resolvedId) return undefined
      const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((file) => /\.(png|jpe?g|webp|svg)$/i.test(file)) : []
      return `export default ${JSON.stringify(files)}`
    },
    configureServer(server) {
      const onChange = (file: string) => {
        if (path.resolve(file).startsWith(dir)) {
          const module = server.moduleGraph.getModuleById(resolvedId)
          if (module) server.moduleGraph.invalidateModule(module)
          server.ws.send({ type: 'full-reload' })
        }
      }
      server.watcher.on('add', onChange)
      server.watcher.on('unlink', onChange)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Carga todas las variables de .env (no solo las VITE_) para la configuracion
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
      publicLogos(),
    ],
    server: {
      // La API (Spring Boot) no tiene CORS: en desarrollo, Vite le reenvia las peticiones a /api
      proxy: {
        '/api': env.API_PROXY_TARGET || 'http://localhost:8080',
      },
    },
  }
})
