import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { PWA_OPTIONS, resolveBasePath } from './src/platform/pwaConfig.ts'

// https://vite.dev/config/
export default defineConfig({
  base: resolveBasePath(process.env.VITE_BASE_PATH),
  plugins: [react(), tailwindcss(), VitePWA(PWA_OPTIONS)],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
            {
              name: 'vendor-motion',
              test: /[\\/]node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/,
            },
            {
              name: 'vendor-supabase',
              test: /[\\/]node_modules[\\/]@supabase[\\/]/,
            },
            {
              name: 'vendor-ui',
              test: /[\\/]node_modules[\\/](lucide-react|qrcode)[\\/]/,
            },
            {
              name: 'ids-data',
              test: /[\\/]src[\\/]games[\\/]text-disassemble[\\/]data[\\/]/,
            },
          ],
        },
      },
    },
  },
})
