import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { server: 'src/server.ts', worker: 'src/worker.ts', setup: 'scripts/setup.ts' },
  format: ['esm'], target: 'node22', clean: true, sourcemap: true,
  // Workspace packages ship as TypeScript source, so they are bundled in.
  noExternal: [/^@apna-mart\//],
});
