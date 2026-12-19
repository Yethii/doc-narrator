import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  build: { target: ['es2022', 'safari17.4'], chunkSizeWarningLimit: 1300 },
  optimizeDeps: { exclude: ['onnxruntime-web', '@wllama/wllama', 'pdfjs-dist'] },
})
