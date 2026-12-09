import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: ['.trycloudflare.com'],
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
              name: 'data-reading-1',
              test: /[\\/]src[\\/]data[\\/]reading[\\/]sherlock-scandal-p[1-5]\.json$/,
            },
            {
              name: 'data-reading-2',
              test: /[\\/]src[\\/]data[\\/]reading[\\/]sherlock-scandal-p([6-9]|10)\.json$/,
            },
            {
              name: 'data-reading-3',
              test: /[\\/]src[\\/]data[\\/]reading[\\/](?!sherlock-scandal-p).*\.json$/,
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
