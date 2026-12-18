import { defineConfig, exports } from 'cf/config';
import * as entrypoint from './server/worker.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'kinlight',
    compatibilityDate: '2026-12-01',
    entrypoint,
    assets: {
      // only the multiplayer routes reach the Worker; everything else is a static file
      runWorkerFirst: ['/ws/*', '/api/*'],
    },
    exports: {
      // one Room per room code, holding presence, battles and trades for two players
      Room: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
