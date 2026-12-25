import { createApp } from './app.mjs';
import { loadPool } from './pool.mjs';
import { createPreviewService } from './preview.mjs';

const PORT = Number(process.env.PORT) || 8901;
const dataDir = process.env.FLYMIC_DATA_DIR || 'data';

const songs = await loadPool(dataDir);
const previewService = createPreviewService({ dataDir });
const app = createApp({ dataDir, songs, previewService });

app.listen(PORT, '0.0.0.0', () => {
  console.log(`FlyMic pe :${PORT} (${songs.length} piese)`);
});
