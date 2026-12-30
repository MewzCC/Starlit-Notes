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
        const modules = new Set<string>()
        for (const item of Object.values(ctx.bundle ?? {})) {
          if (
            item.type !== 'chunk' ||
            !/\/(Drive\/(launch|engine)\.ts|Home\/HomePage\.tsx)$/.test(item.facadeModuleId ?? '')
          )
            continue
          modules.add('/' + item.fileName)
          for (const name of item.imports) {
            if (name.endsWith('.js') && !html.includes('/' + name)) modules.add('/' + name)
          }
        }
        const { outputFiles } = buildSync({
          entryPoints: ['src/firstPaint.ts'],
          bundle: true,
          write: false,
          minify: true,
          format: 'iife',
          define: { __ISLAND_MODULES__: JSON.stringify([...modules]) },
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
