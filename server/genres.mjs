// Genuri normalizate (aceeași vocabulară pentru hitster și pentru biblioteca personală).

export const GENRES = [
  'rock', 'metal', 'pop', 'hiphop', 'electronic', 'rnb', 'punk', 'indie', 'country',
  'folk', 'jazz', 'blues', 'classical', 'latin', 'film', 'reggae', 'funk', 'ska', 'schlager', 'world',
];

export function normGenre(raw) {
  const g = String(raw ?? '').toLowerCase();
  if (!g) return null;
  if (/metal/.test(g)) return 'metal';
  if (/hip-hop|hip hop|rap\b|\btrap\b|drill|grime/.test(g) && !/rock/.test(g)) return 'hiphop';
  if (/dance.?pop|electropop|synth.?pop/.test(g)) return 'pop';
  if (/house|techno|electro|dance|edm|trance|drum and bass|drum'n'bass|dnb|dubstep|bass|ambient|synth|idm|garage|breakbeat|downtempo/.test(g)) return 'electronic';
  if (/schlager/.test(g)) return 'schlager';
  if (/rock|grunge|hard|garage rock|britpop|shoegaze|emo|post/.test(g)) {
    if (/indie|alternative|new wave|cold wave/.test(g) && !/hard|heavy|metal/.test(g)) return 'indie';
    return /punk/.test(g) ? 'punk' : 'rock';
  }
  if (/indie|alternative/.test(g)) return 'indie';
  if (/punk/.test(g)) return 'punk';
  if (/hip|rap/.test(g)) return 'hiphop';
  if (/funk/.test(g)) return 'funk';
  if (/r&b|soul|rnb|neo soul/.test(g)) return 'rnb';
  if (/jazz/.test(g)) return 'jazz';
  if (/blues/.test(g)) return 'blues';
  if (/classical|opera|baroque|orchestr|chamber|piano/.test(g)) return 'classical';
  if (/country|bluegrass|americana|hillbilly/.test(g)) return 'country';
  if (/folk|singer|songwriter|chanson/.test(g)) return 'folk';
  if (/latin|salsa|cuban|bossa|tango|samba|reggaeton|bachata|merengue|flamenco|mexican|corrido|norteno|norteño|mariachi|banda|tejano|cumbia/.test(g)) return 'latin';
  if (/soundtrack|score|musical|film|stage/.test(g)) return 'film';
  if (/ska/.test(g)) return 'ska';
  if (/reggae|dancehall/.test(g)) return 'reggae';
  if (/pop/.test(g)) return 'pop';
  if (/world|europe|afric|asia|celtic|klezmer/.test(g)) return 'world';
  return null;
}

export const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];

export function decadeOf(year) {
  const y = Number(year);
  if (!Number.isFinite(y)) return null;
  return Math.floor(y / 10) * 10;
}
