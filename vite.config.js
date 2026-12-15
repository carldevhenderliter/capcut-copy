import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { outDir: 'dist', rollupOptions:{input:['index.html','recorder.html']}, commonjsOptions:{include:[/node_modules/,/electron\/(transitions|effects|color|blend|masks|chroma)\.cjs$/]} } });
