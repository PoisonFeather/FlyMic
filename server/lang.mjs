// Detectare rapida de limba/grila, fara dependinte externe.
// - isGerman(): piese in limba germana (artisti care canta germana + cuvinte germane specifice in titlu)
// - isDubstep(): dubstep/brostep/riddim (lista de artisti + cuvinte-cheie)

const STRONG = [
  'ich', 'nicht', 'und', 'mein', 'meine', 'meinen', 'meinem', 'dein', 'deine', 'deinen',
  'bist', 'sind', 'habe', 'hast', 'haben', 'kann', 'kannst', 'muss', 'musst', 'magst', 'soll', 'sollst',
  'mich', 'dich', 'sich', 'uns', 'euch', 'mir', 'dir', 'ihm', 'ihn', 'ihnen',
  'wenn', 'weil', 'dass', 'doch', 'denn', 'warum', 'wieso', 'fur', 'uber', 'unter', 'zwischen',
  'ohne', 'gegen', 'zum', 'zur', 'vom', 'durch', 'jetzt', 'hier', 'dort', 'mehr', 'sehr', 'nur', 'ganz',
  'kein', 'keine', 'keinen', 'immer', 'nie', 'schon', 'noch', 'aber', 'oder', 'auch',
  'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn',
  'nachts', 'liebe', 'herz', 'traum', 'träume', 'sommer', 'winter', 'regen', 'sonne', 'mond', 'sterne',
  'haus', 'strasse', 'mann', 'frau', 'freund', 'kinder', 'himmel', 'hölle', 'feuer', 'wasser', 'blumen',
  'allein', 'zusammen', 'zurück', 'niemand', 'alles', 'nichts', 'etwas', 'jemand', 'andere', 'anderen',
  'leben', 'welt', 'zeit', 'tage', 'schön', 'schöner', 'fremder', 'spuren', 'brücken', 'musst',
  'geträumt', 'nachts', 'wunder', 'bißchen', 'frieden', 'krieg', 'kriege', 'wart', 'sind', 'geht',
];
const WEAK = [
  'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'du', 'wir',
  'ihr', 'er', 'sie', 'es', 'war', 'will', 'was', 'man', 'hat', 'bin', 'mag', 'tag', 'wie', 'wer',
  'wo', 'aus', 'bei', 'nach', 'vor', 'seit', 'mit', 'auf', 'so',
];

// artisti care canta aproape exclusiv in germana
const HARD_ARTISTS = [
  'nena', 'helene fischer', 'peter maffay', 'udo lindenberg', 'herbert grönemeyer', 'herbert gronemeyer',
  'marius müller-westernhagen', 'andrea berg', 'andreas gabalier', 'mickie krause', 'roland kaiser',
  'matthias reim', 'die toten hosen', 'die ärzte', 'die arzte', 'wir sind helden', 'sportfreunde stiller',
  'fettes brot', 'deichkind', 'rammstein', 'ooomph', 'eisbrecher', 'in extremo', 'subway to sally',
  'unheilig', 'frei.wild', '257ers', 'alligatoah', 'sido', 'bushido', 'kollegah', 'farid bang',
  'haftbefehl', 'kool savas', 'raf camora', 'bonez mc', 'apache 207', 'capital bra', 'ufo361',
  'shirin david', 'loredana', 'luciano', 'mero', 'nimo', 'azet', 'zuna', 'gzuz', 'sa4', 'lune',
  'max giesinger', 'mark forster', 'wincent weiss', 'namika', 'sarah connor', 'santiano', 'juli',
  'silbermond', 'tokio hotel', 'schnipo schranke', 'trailerpark', 'blümchen', '2raumwohnung',
  'nicole', 'dj ötzi', 'dj otzi', 'connie francis',
];
// artisti care canta in ambele limbi (engleza + germana) → decide titlul
const SOFT_ARTISTS = ['kraftwerk', 'scooter', 'enigma', 'modern talking', 'sandra', 'howard carpendale',
  'michael schulte', 'lena', 'anna loos', 'cro', 'gims', 'kiz', 'philipp dittberner'];

const DUB_ARTISTS = [
  'skrillex', 'excision', 'zomboy', 'virtual riot', 'datsik', 'doctor p', 'flux pavilion', 'rusko',
  'caspa', 'borgore', 'downlink', 'subtronics', 'svdden death', 'dion timmer', 'dubloadz',
  '12th planet', 'eptic', 'must die', 'phaseone', 'barely alive', 'modestep', 'ganja white night',
  'boogie t', 'kompany', 'riot ten', 'wooli', 'leotrix', 'oddprophet', 'hekler', 'space laces',
  'kill the noise', 'zeds dead', 'liquid stranger', 'cookie monsta', 'funtcase', 'trampa',
  'mastadon', 'infekt', 'marauda', 'kill feed', 'ace aura', 'sullivan king', 'crankdat',
  'nosphere', 'yookie', 'kai wachi', 'he$h', 'skeen', 'nitro fun', 'noisia', 'pegboard nerds',
  'virus syndicate', 'dodge & fuski', 'spag heddy', 'snails', 'habstrakt', 'bro safari', 'monxx',
  'stuca', 'au5', 'evilwave', 'crispin', 'trollphace', 'nortek', 'lucidity', 'jantzen',
];
const DUB_TITLE = /dubstep|brostep|riddim|tearout/i;

const lc = (s) => String(s ?? '').toLowerCase();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasArtist = (artist, list) => list.some((a) => new RegExp(`(^|[^a-z0-9])${esc(a)}([^a-z0-9]|$)`).test(artist));

function titleScore(title) {
  const words = lc(title).replace(/[^\p{L}\s'-]+/gu, ' ').split(/[\s'-]+/).filter(Boolean);
  const uniq = new Set(words);
  let strong = 0, weak = 0;
  for (const w of uniq) {
    if (STRONG.includes(w)) strong++;
    else if (WEAK.includes(w)) weak++;
  }
  return { strong, weak };
}

export function isGerman(song) {
  const artist = lc(song.artist);
  const title = String(song.title ?? '');
  if (hasArtist(artist, HARD_ARTISTS)) return true;
  const { strong, weak } = titleScore(title);
  const umlaut = /[äöüß]/i.test(title);
  if (hasArtist(artist, SOFT_ARTISTS)) return strong >= 1 || umlaut;
  if (strong >= 2) return true;
  if (strong >= 1 && (weak >= 1 || umlaut)) return true;
  return umlaut && (strong + weak) >= 1;
}

export function isDubstep(song) {
  const title = lc(song.title);
  const artist = lc(song.artist);
  if (DUB_TITLE.test(title) || DUB_TITLE.test(artist)) return true;
  return hasArtist(artist, DUB_ARTISTS) || hasArtist(`${artist} ${title}`, DUB_ARTISTS.filter((a) => a.length >= 6));
}
