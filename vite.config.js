import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Iconos: el barril y cada icono no tienen efectos secundarios, así que el build
// puede llevar cada uno solo a las pantallas que lo usan.
const SIDE_EFFECT_FREE = /[\\/]src[\\/]components[\\/](icons\.jsx|icon-set[\\/])/

// Librerías que se usan en todas las pantallas: en su propio archivo para que el
// navegador las conserve en caché aunque cambie el código de la app.
const VENDOR_CHUNKS = [
  ['react', /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/],
  ['firebase', /[\\/]node_modules[\\/](firebase|@firebase|re2js|idb|tslib)[\\/]/],
]

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      treeshake: {
        moduleSideEffects: (id) => !SIDE_EFFECT_FREE.test(id),
      },
      output: {
        // Junta los trozos muy pequeños (iconos sueltos, utilidades) con otros
        // que se cargan a la vez, para no pedir decenas de archivos diminutos.
        experimentalMinChunkSize: 20_000,
        manualChunks(id) {
          for (const [name, pattern] of VENDOR_CHUNKS) {
            if (pattern.test(id)) return name
          }
          return undefined
        },
      },
    },
  },
})
