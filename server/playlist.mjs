const SPOTIFY_HOST = /^https?:\/\/(open\.)?spotify\.com\/playlist\/[A-Za-z0-9]+/;
const APPLE_HOST = /^https?:\/\/music\.apple\.com\//;

export function detectPlaylistUrl(url) {
  const u = String(url ?? '').trim();
  if (SPOTIFY_HOST.test(u)) return 'spotify';
  if (APPLE_HOST.test(u)) return 'apple';
  return null;
}

function findTrackList(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const v of node) {
      const r = findTrackList(v);
      if (r) return r;
    }
    return null;
  }
  if (Array.isArray(node.trackList) && node.trackList.length) return node.trackList;
  for (const v of Object.values(node)) {
    const r = findTrackList(v);
    if (r) return r;
  }
  return null;
}

function findEntity(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const v of node) {
      const r = findEntity(v);
      if (r) return r;
    }
    return null;
  }
  if (Array.isArray(node.trackList)) return node;
  for (const v of Object.values(node)) {
    const r = findEntity(v);
    if (r) return r;
  }
  return null;
}

/** Parsează pagina embed a unui playlist public Spotify (fără cheie API). */
export function parseSpotifyEmbed(html) {
  const m = String(html).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('spotify embed: lipsește __NEXT_DATA__');
  const data = JSON.parse(m[1]);
  const entity = findEntity(data);
  const list = entity?.trackList ?? [];
  return {
    name: entity?.name ?? entity?.title ?? '',
    tracks: list.map((t) => ({
      title: String(t.title ?? '').trim(),
      artist: String(t.subtitle ?? '').trim(),
      spotifyId: String(t.uri ?? '').replace(/^spotify:track:/, ''),
    })).filter((t) => t.title && t.artist),
  };
}

function yearOfDate(s) {
  const y = parseInt(String(s ?? '').slice(0, 4), 10);
  return Number.isInteger(y) && y > 1800 ? y : null;
}

function appleIdFromUrl(u) {
  const m = String(u ?? '').match(/\/song\/[^/]+\/(\d+)/) || String(u ?? '').match(/[?&]i=(\d+)/) || String(u ?? '').match(/\/album\/[^/]+\/(\d+)/);
  return m ? m[1] : null;
}

/** Parsează pagina publică Apple Music (JSON-LD MusicPlaylist/MusicAlbum/ItemList). */
export function parseAppleMusicPage(html) {
  const blocks = [...String(html).matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  let playlist = null;
  let tracks = [];
  for (const b of blocks) {
    let obj;
    try {
      obj = JSON.parse(b.trim());
    } catch {
      continue;
    }
    const candidates = Array.isArray(obj) ? obj : [obj];
    for (const o of candidates) {
      if (!o || typeof o !== 'object') continue;
      const arr = o.tracks || o.track || o.itemListElement || [];
      if (!Array.isArray(arr) || arr.length === 0) continue;
      if (!playlist) playlist = o;
      for (const t of arr) {
        const by = Array.isArray(t.byArtist) ? t.byArtist[0] : t.byArtist;
        const title = String(t.name ?? t.item?.name ?? '').trim();
        const artist = String(by?.name ?? t.item?.byArtist?.[0]?.name ?? '').trim();
        if (!title) continue;
        const albumObj = t.album ?? null;
        const album = typeof albumObj === 'string' ? albumObj : String(albumObj?.name ?? t.item?.album?.name ?? '').trim() || null;
        const date = t.datePublished ?? t.releaseDate ?? albumObj?.datePublished;
        const appleId = appleIdFromUrl(t.url ?? t['@id'] ?? t.item?.url ?? '');
        if (!artist && !appleId) continue; // fără artist și fără id nu se poate rezolva
        tracks.push({ title, artist, album, year: yearOfDate(date), appleId });
      }
      if (tracks.length) break;
    }
    if (tracks.length) break;
  }
  if (!playlist) throw new Error('apple music: nu am găsit lista de piese');
  return { name: String(playlist.name ?? ''), tracks };
}
