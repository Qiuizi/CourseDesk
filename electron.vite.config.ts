import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: { '@shared': resolve('src/shared') },
    },
    build: {
      rollupOptions: { input: { index: resolve('src/main/index.ts') } },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: { '@shared': resolve('src/shared') },
    },
    build: {
      rollupOptions: { input: { index: resolve('src/preload/index.ts') } },
    },
  },
  renderer: {
    root: resolve('src/renderer'),
    resolve: {
      alias: { '@shared': resolve('src/shared') },
    },
    plugins: [react()],
    build: {
      minify: true,
      sourcemap: false,
      target: 'chrome130',
      reportCompressedSize: false,
      cssCodeSplit: true,
      rollupOptions: {
        input: { index: resolve('src/renderer/index.html') },
        output: {
          // 把体积稳定的 React 运行时分出来，业务代码更新时命中缓存、不重复拉
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) {
                return 'react-vendor';
              }
              return 'vendor';
            }
            return undefined;
          },
        },
      },
    },
  },
});
