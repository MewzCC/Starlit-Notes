import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { buildSync } from 'esbuild'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'early-media',
      apply: 'build',
      transformIndexHtml(html, ctx) {
        // Run after the Go-injected public metadata but before blocking styles.
        const engine = Object.values(ctx.bundle ?? {}).find(
          (item) => item.type === 'chunk' && item.facadeModuleId?.endsWith('/Drive/engine.ts'),
        )
        const { outputFiles } = buildSync({
          entryPoints: ['src/firstPaint.ts'],
          bundle: true,
          write: false,
          minify: true,
          format: 'iife',
          define: { __ISLAND_ENGINE__: JSON.stringify(engine ? '/' + engine.fileName : '') },
        })
        return html.replace(
          '</title>',
          () => '</title><script>' + outputFiles[0].text + '</script>',
        )
      },
    },
  ],
  assetsInclude: ['**/*.cur', '**/*.ani', '**/*.mp4'],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'antd'],
          utils: ['axios', 'gsap', 'echarts', 'echarts-for-react'],
        },
      },
    },
    target: 'esnext',
    minify: 'esbuild',
  },
  server: {
    port: 3000,
    proxy: {
      '^/(rss\\.xml|sitemap\\.xml|robots\\.txt)$': 'http://localhost:8080',
      '/uploads/': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
