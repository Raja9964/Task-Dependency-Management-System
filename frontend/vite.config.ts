/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// GitHub Pages serves 404.html for unknown paths; send those visitors to the app instead.
function pagesFallback(): Plugin {
  let base = '/'
  return {
    name: 'pages-fallback',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '404.html',
        source: `<!doctype html>
<meta charset="utf-8" />
<title>TaskWeave</title>
<script>location.replace(${JSON.stringify(base)} + location.hash)</script>
<a href="${base}">Open TaskWeave</a>
`,
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const demo = loadEnv(mode, process.cwd()).VITE_DEMO === 'true'

  return {
    // The demo build is published at https://raja9964.github.io/TaskWeave/
    base: demo ? '/TaskWeave/' : '/',
    plugins: [react(), tailwindcss(), demo && pagesFallback()],
    server: { port: 5101, strictPort: true },
    preview: { port: 5101, strictPort: true },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  }
})
