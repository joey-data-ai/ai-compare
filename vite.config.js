import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 本地开发时，通过 Vite dev server 代理各家大模型 API，解决浏览器 CORS 跨域问题。
// API Key 只存在用户本机浏览器，不经过任何第三方服务器。
export default defineConfig({
  plugins: [vue()],
  // Electron 打包后用 file:// 协议加载，资源路径必须相对
  base: './',
  build: {
    rollupOptions: {
      output: {
        // 关键：打包成 IIFE（不用 ES module），否则 file:// 下 module 脚本被 Chromium CORS 拦截 → 白屏
        format: 'iife',
        inlineDynamicImports: true
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      // DeepSeek 官方 API
      '/ds-api': {
        target: 'https://api.deepseek.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ds-api/, '')
      },
      // 火山方舟（豆包）OpenAI 兼容端点
      '/ark-api': {
        target: 'https://ark.cn-beijing.volces.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ark-api/, '')
      },
      // 腾讯 TokenHub（混元 / 多模型网关）OpenAI 兼容端点
      '/hunyuan-api': {
        target: 'https://tokenhub.tencentmaas.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/hunyuan-api/, '')
      },
      // 博查搜索（联网功能）
      '/bocha-api': {
        target: 'https://api.bochaai.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/bocha-api/, '')
      }
    }
  }
})
