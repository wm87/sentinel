import { defineConfig } from 'vitest/config';

export default defineConfig({
    base: './',
    server: {
        port: 5173,
        open: true
    },
    build: {
        outDir: 'dist',
        // Eine Source-Map würde den kompletten Quelltext mit ausliefern.
        sourcemap: false,
        // Die Karten-Engine ist allein schon 1 MB groß. Sie wird getrennt geladen, während die Daten kommen.
        chunkSizeWarningLimit: 1100,
        // Die Lizenzen der mitgelieferten Bibliotheken verlangen, dass ihr Text dabei ist.
        license: { fileName: 'third-party-licenses.md' }
    },
    test: {
        include: ['tests/**/*.test.ts']
    }
});
