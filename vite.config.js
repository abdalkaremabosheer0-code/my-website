import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import sayitDataIndexPlugin from './scripts/sayitDataIndex.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), sayitDataIndexPlugin()],
  server: {
    allowedHosts: ['.trycloudflare.com'],
    watch: {
      ignored: ['**/_backups/**'],
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
            },
            {
              name: 'vendor-supabase',
              test: /[\\/]node_modules[\\/]@supabase[\\/]/,
            },
            {
              name: 'data-vocab-basic',
              test: /[\\/]src[\\/]data[\\/]vocab[\\/].*(a2|b1).*\.json$/i,
            },
            {
              name: 'data-vocab-adv',
              test: /[\\/]src[\\/]data[\\/]vocab[\\/](?!.*(a2|b1)).*\.json$/i,
            },
          ],
        },
      },
    },
  },
})
