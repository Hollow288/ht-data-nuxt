// nuxt.config.ts
// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  modules: ['@pinia/nuxt', '@nuxtjs/color-mode'],
  runtimeConfig: {
    public: {
      enableMock: process.env.NUXT_PUBLIC_ENABLE_MOCK === 'true'
    }
  },
  nitro: {
    // Keep Prism's language registrations when bundling the server.
    moduleSideEffects: ['prismjs/components/'],
    devProxy: {
      '/hotta-api': {
        target: process.env.NUXT_DEV_API_TARGET || 'http://127.0.0.1:5777/api/v1/',
        changeOrigin: true
      }
    }
  },
  vite: {
    build: {
      rolldownOptions: {
        // Prism 1 language modules reference a global. Give the bundler an explicit dependency.
        transform: { inject: { Prism: ['prismjs', 'default'] } }
      }
    },
    optimizeDeps: {
      include: ['naive-ui']
    },
    ssr: {
      // Handle ESM on the server without excluding browser dependency pre-bundling.
      noExternal: ['naive-ui', 'vueuc', '@css-render/vue3-ssr']
    }
  },
  css: ['~/assets/css/global.css',
    'remixicon/fonts/remixicon.css'],
  colorMode: {
    preference: 'system', // 默认跟随系统明暗主题
    fallback: 'light',
    classSuffix: '',     // 这样 html 上的类名是 .dark 而不是 .dark-mode
    storageKey: 'nuxt-color-mode'
  },
  app: {
    head: {
      title: 'Hollow’s Space',
      htmlAttrs: {
        lang: 'zh-CN'
      },
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;450;500;550;600;650;700;750&display=swap'
        }

      ]
    }
  }
})
