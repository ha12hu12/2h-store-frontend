import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  // أثناء التطوير: المتصفح يكلّم نفس الدومين (localhost) وفايت يمرّر الطلبات للباك إند.
  // نفس الفكرة بالضبط تصير في الإنتاج عن طريق vercel.json (rewrites).
  const target = env.DEV_API_TARGET || 'http://localhost:8000'
  const proxy = {
    '/api': { target, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
    '/auth': { target, changeOrigin: true },
  }

  // إعدادات Firebase (عامة وليست سرية) تنحقن داخل الـ service worker وقت البناء
  const firebaseConfig = {
    apiKey: env.VITE_FIREBASE_API_KEY || '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: env.VITE_FIREBASE_APP_ID || '',
  }

  return {
    plugins: [
      react(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.js',
        registerType: 'prompt', // ما نحدّث التطبيق فجأة وهو يكتب؛ نعرض زر "حدّث الآن"
        injectRegister: false,
        devOptions: { enabled: false },
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,woff2,png,ico,svg,webmanifest}'],
          globIgnores: ['**/*vietnamese*.woff2', '**/*latin-ext*.woff2'], // نخفف حجم التحميل الأول: الخط العربي واللاتيني يكفون
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        },
        manifest: {
          id: '/',
          name: '2h-store',
          short_name: '2h-store',
          description: 'متجر العائلة: أضف منتجاتك، اشتر، وتابع ديونك — حتى بدون نت.',
          lang: 'ar',
          dir: 'rtl',
          start_url: '/?source=pwa',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          theme_color: '#203C94',
          background_color: '#3A54A4',
          categories: ['shopping'],
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
          shortcuts: [
            { name: 'أضف منتج', url: '/new', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
            { name: 'مشترياتي', url: '/purchases', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          ],
        },
      }),
    ],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __FIREBASE_CONFIG__: JSON.stringify(firebaseConfig),
    },
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
    build: { target: 'es2020' },
  }
})
