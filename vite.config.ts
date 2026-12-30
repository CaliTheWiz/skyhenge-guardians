import { defineConfig, type Plugin } from 'vite';

/** Names the files that are only loaded later on, and what they share, in the page itself. A browser may then fetch them once it has nothing better to do, and
    public/sw.js, which goes by what the page names, keeps them for playing with no connection. */
const later = (): Plugin => ({
  name: 'later',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle }) =>
      Object.values(bundle ?? {}).flatMap(f =>
        (f.type === 'chunk' ? !f.isEntry : f.fileName.includes('.worker')) ? [{ tag: 'link', attrs: { rel: 'prefetch', as: 'script', crossorigin: true, href: './' + f.fileName }, injectTo: 'head' as const }] : [],
      ),
  },
});

export default defineConfig({
  base: './', // relative links, so the build works at any address or sub-folder
  publicDir: 'public', // holds _headers and nothing else; every asset is generated in code
  plugins: [later()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    minify: 'esbuild',
    chunkSizeWarningLimit: 1800, // three.js and the game ship as one file, but for the desert and the story before the first run
  },
  esbuild: {
    drop: ['console', 'debugger'],
  },
});
