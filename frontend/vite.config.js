import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { offlineShell } from './offline-shell.js'

const apiPort = Number(process.env.ACS_API_PORT || 8080)
const pdfDirectories = ['cmaps', 'standard_fonts', 'iccs', 'wasm']

export default defineConfig({
  plugins: [
    react(),
    viteStaticCopy({
      targets: pdfDirectories.map((directory) => ({
        src: 'node_modules/pdfjs-dist/' + directory + '/*',
        dest: 'pdfjs/' + directory,
        rename: { stripBase: true },
      })),
    }),
    offlineShell(),
  ],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:' + apiPort, ws: true },
    },
  },
})
