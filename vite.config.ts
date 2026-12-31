import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Pré-carrega as fontes da primeira tela (corpo e título) em paralelo
// com CSS/JS. Sem isto o navegador só descobre os woff2 depois de ler
// o CSS, pinta com a fonte reserva e troca no meio da leitura.
function preloadCriticalFonts(): Plugin {
  const critical = [
    /figtree-latin-400-normal-[\w-]+\.woff2$/,
    /figtree-latin-600-normal-[\w-]+\.woff2$/,
    /poppins-latin-600-normal-[\w-]+\.woff2$/,
  ]
  return {
    name: 'preload-critical-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return []
        return Object.keys(ctx.bundle)
          .filter((file) => critical.some((re) => re.test(file)))
          .map((file) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              href: `/${file}`,
              as: 'font',
              type: 'font/woff2',
              crossorigin: true,
            },
            injectTo: 'head' as const,
          }))
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), preloadCriticalFonts()],
})
