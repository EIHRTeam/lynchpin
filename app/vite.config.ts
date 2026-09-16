import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react({
      // React Compiler —— 自动记忆化，无需手写 useMemo / useCallback。
      // @vitejs/plugin-react 6 通过 oxc 内置支持，无需再装 babel 插件。
      compiler: true,
    }),
    tailwindcss(),
  ],
  server: {
    port: 5273,
    // 原站接口无 CORS 头，开发/预览时用代理透传，保持与原站一致的相对路径调用。
    // 代理不可用时前端会自动回退到抓取的本地快照（src/data/lynchpin-api.json）。
    proxy: {
      '/lynchpin/api': {
        target: 'https://ak.hypergryph.com',
        changeOrigin: true,
        secure: true,
      },
    },
  },
  preview: {
    port: 5273,
    proxy: {
      '/lynchpin/api': {
        target: 'https://ak.hypergryph.com',
        changeOrigin: true,
        secure: true,
      },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
