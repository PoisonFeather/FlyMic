import { stat } from 'node:fs/promises';
import path from 'node:path';
import { createApp } from './app.mjs';
import { loadPool } from './pool.mjs';
import { createPreviewService } from './preview.mjs';

const PORT = Number(process.env.PORT) || 8901;
const dataDir = process.env.FLYMIC_DATA_DIR || 'data';
const poolFile = path.join(dataDir, 'pool.json');

const songs = await loadPool(dataDir);
const previewService = createPreviewService({ dataDir });
const app = createApp({ dataDir, songs, previewService });

app.listen(PORT, '0.0.0.0', () => {
  console.log(`FlyMic pe :${PORT} (${songs.length} piese)`);
});

// reîncarcă pool-ul automat când pool.json e rescris pe host (ex. după npm run pool)
let lastMtime = (await stat(poolFile)).mtimeMs;
setInterval(async () => {
  try {
    const m = (await stat(poolFile)).mtimeMs;
    if (m === lastMtime) return;
    lastMtime = m;
    const next = await loadPool(dataDir);
    app.locals.reloadPool(next);
    console.log(`pool reîncărcat: ${next.length} piese`);
  } catch (e) {
    console.error('reload pool:', e.message);
  }
}, 3000).unref();
