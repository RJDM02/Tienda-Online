import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  // Preserve the VPS .env files; expose only explicitly public application values.
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_');
  return {
    plugins: [react()],
    base: '/',
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    define: {
      'process.env.REACT_APP_API_BASE_URL': JSON.stringify(env.REACT_APP_API_BASE_URL || ''),
      'process.env.REACT_APP_BUILD_ID': JSON.stringify(env.REACT_APP_BUILD_ID || 'dev'),
    },
    build: {
      outDir: 'build', emptyOutDir: true, manifest: true,
      target: ['chrome87', 'edge88', 'firefox78', 'safari14'],
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [{
              name: 'framework',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/,
            }],
          },
        },
      },
    },
  };
});
