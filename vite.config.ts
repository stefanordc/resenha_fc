import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { APP_CONFIG } from './src/config/appConfig';

function injectAppTitlePlugin() {
  return {
    name: 'inject-app-title',
    transformIndexHtml(html: string) {
      return html.replace('__APP_TITLE__', APP_CONFIG.name);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), injectAppTitlePlugin()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8001',
        changeOrigin: true,
      },
    },
  },
});
