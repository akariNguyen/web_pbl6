import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const proxy = {
    '/backend/upig': {
      target: env.UPIG_API_URL || 'http://172.20.10.5:8010',
      changeOrigin: true,
      configure(proxy: import('vite').HttpProxy.ProxyServer) {
        proxy.on('proxyReq', (request, incoming) => {
          if (incoming.url?.startsWith('/api/v1/') && env.UPIG_API_KEY) request.setHeader('X-API-Key', env.UPIG_API_KEY)
        })
      },
      rewrite: (path: string) => path.replace(/^\/backend\/upig/, ''),
    },
  }
  return { plugins: [react(), tailwindcss()], server: { proxy }, preview: { proxy } }
})
