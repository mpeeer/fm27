import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base keeps the build portable: it works on GitHub Pages
// (https://<user>.github.io/<repo>/) and from any sub-path or local preview.
export default defineConfig({
  base: './',
  plugins: [react()],
});
