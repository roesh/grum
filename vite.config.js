import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // 相对路径：GitHub Pages 部署在 /memo/ 子路径下也能找到资源
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    open: true
  }
});
