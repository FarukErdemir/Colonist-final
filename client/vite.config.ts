import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    // editör/araç geçici dosyaları izlemeye alınınca chokidar EBUSY ile vite'ı düşürüyor
    watch: { ignored: ['**/*.tmp', '**/*.tmpdir/**'] },
  },
});
