// cards.js — the original card pool for Ember & Tide: Lantern Duel.
//
// Four suits carry the festival's four lantern colours:
//   Ember (red)   — direct damage and aggressive minions
//   Tide  (blue)  — card draw, freezing and swift riders
//   Leaf  (green) — healing, Guard minions and growing tokens
//   Star  (gold)  — shields, buffs and finishing spells
//
// Every card is plain data. `kind` is 'minion' or 'spell'; minions carry
// atk/hp plus optional keywords (swift = may attack the turn it is played,
// guard = enemies must attack it first). `effect` names a battlecry (for
// minions) or the spell's resolution, interpreted by engine.js. `motif`
// picks the vector illustration drawn on the card face by render.js — all
// artwork is drawn in code, there are no image assets anywhere in the game.

export const SUITS = {
  ember: {
    name: 'Ember',
    deep: '#7a1d12',
    main: '#c73e1d',
    bright: '#f0762e',
    pale: '#ffd9b0',
    ink: '#fff3e4',
  },
  tide: {
    name: 'Tide',
    deep: '#0d3557',
    main: '#1d6fa5',
    bright: '#3fa7d6',
    pale: '#c4e7f5',
    ink: '#eaf7ff',
  },
  leaf: {
    name: 'Leaf',
    deep: '#1d4a22',
    main: '#3d8b45',
    bright: '#74c365',
    pale: '#d8f0c8',
    ink: '#f2fbe9',
  },
  star: {
    name: 'Star',
    deep: '#6b4a08',
    main: '#b8860b',
    bright: '#e8b93c',
    pale: '#ffeec2',
    ink: '#fff8e1',
  },
};

// The pool: 21 collectible cards. Effect vocabulary (engine.js resolves):
//   damage-random-enemy n   battlecry/spell damage to a random enemy minion,
//                           or the enemy hero when their board is empty
//   damage-hero n           damage straight to the enemy hero
//   damage-all-enemy-minions n
//   draw n / heal n / shield n
//   freeze-random-enemy     a random enemy minion cannot attack next turn
//   summon-token            a 1/1 Sapling joins your board if there is room
//   buff-allies             your other minions gain +1 attack
//   buff-board              all your minions gain +1/+1
//   heal-draw               heal your hero 5 and draw a card
//   damage-hero-draw        deal 4 to the enemy hero and draw a card
export const CARD_POOL = [
  // ---- Ember: burn bright, burn fast -------------------------------------
  {
    id: 'cinder-imp', name: 'Cinder Imp', suit: 'ember', kind: 'minion',
    cost: 1, atk: 2, hp: 1, swift: true, motif: 'imp',
    text: 'Swift. It strikes before the smoke clears.',
  },
  {
    id: 'ember-archer', name: 'Ember Archer', suit: 'ember', kind: 'minion',
    cost: 2, atk: 3, hp: 2, motif: 'archer',
    effect: { type: 'damage-random-enemy', n: 1 },
    text: 'Battlecry: deal 1 damage to a random enemy.',
  },
  {
    id: 'forge-brute', name: 'Forge Brute', suit: 'ember', kind: 'minion',
    cost: 4, atk: 5, hp: 4, motif: 'brute',
    text: 'Hammered out of a festival bell. Still ringing.',
  },
  {
    id: 'phoenix-herald', name: 'Phoenix Herald', suit: 'ember', kind: 'minion',
    cost: 6, atk: 6, hp: 5, motif: 'phoenix',
    effect: { type: 'damage-random-enemy', n: 2 },
    text: 'Battlecry: deal 2 damage to a random enemy.',
  },
  {
    id: 'flame-lash', name: 'Flame Lash', suit: 'ember', kind: 'spell',
    cost: 2, motif: 'lash',
    effect: { type: 'damage-hero', n: 3 },
    text: 'Deal 3 damage to the enemy hero.',
  },

  // ---- Tide: patience, frost and sudden currents --------------------------
  {
    id: 'tide-sprite', name: 'Tide Sprite', suit: 'tide', kind: 'minion',
    cost: 2, atk: 2, hp: 3, motif: 'sprite',
    effect: { type: 'draw', n: 1 },
    text: 'Battlecry: draw a card.',
  },
  {
    id: 'mist-warden', name: 'Mist Warden', suit: 'tide', kind: 'minion',
    cost: 3, atk: 2, hp: 5, guard: true, motif: 'warden',
    text: 'Guard. Enemies must attack this first.',
  },
  {
    id: 'wave-rider', name: 'Wave Rider', suit: 'tide', kind: 'minion',
    cost: 3, atk: 4, hp: 3, swift: true, motif: 'rider',
    text: 'Swift. The crest carries her straight in.',
  },
  {
    id: 'frost-sage', name: 'Frost Sage', suit: 'tide', kind: 'minion',
    cost: 4, atk: 3, hp: 4, motif: 'sage',
    effect: { type: 'freeze-random-enemy' },
    text: 'Battlecry: Freeze a random enemy minion.',
  },
  {
    id: 'riptide', name: 'Riptide', suit: 'tide', kind: 'spell',
    cost: 4, motif: 'riptide',
    effect: { type: 'damage-all-enemy-minions', n: 2 },
    text: 'Deal 2 damage to all enemy minions.',
  },

  // ---- Leaf: roots hold, lanterns mend ------------------------------------
  {
    id: 'leaf-sprout', name: 'Leaf Sprout', suit: 'leaf', kind: 'minion',
    cost: 1, atk: 1, hp: 2, motif: 'sprout',
    effect: { type: 'heal', n: 2 },
    text: 'Battlecry: restore 2 Health to your hero.',
  },
  {
    id: 'thorn-bear', name: 'Thorn Bear', suit: 'leaf', kind: 'minion',
    cost: 3, atk: 3, hp: 5, guard: true, motif: 'bear',
    text: 'Guard. Enemies must attack this first.',
  },
  {
    id: 'grove-keeper', name: 'Grove Keeper', suit: 'leaf', kind: 'minion',
    cost: 4, atk: 3, hp: 4, motif: 'keeper',
    effect: { type: 'summon-token' },
    text: 'Battlecry: summon a 1/1 Sapling.',
  },
  {
    id: 'elder-oak', name: 'Elder Oak', suit: 'leaf', kind: 'minion',
    cost: 6, atk: 5, hp: 8, guard: true, motif: 'oak',
    effect: { type: 'shield', n: 4 },
    text: 'Guard. Battlecry: gain 4 Shield.',
  },
  {
    id: 'renewal', name: 'Renewal', suit: 'leaf', kind: 'spell',
    cost: 2, motif: 'renewal',
    effect: { type: 'heal-draw' },
    text: 'Restore 5 Health to your hero. Draw a card.',
  },

  // ---- Star: shields up, banners high --------------------------------------
  {
    id: 'star-acolyte', name: 'Star Acolyte', suit: 'star', kind: 'minion',
    cost: 2, atk: 2, hp: 2, motif: 'acolyte',
    effect: { type: 'shield', n: 3 },
    text: 'Battlecry: gain 3 Shield.',
  },
  {
    id: 'banner-bearer', name: 'Banner Bearer', suit: 'star', kind: 'minion',
    cost: 3, atk: 2, hp: 3, motif: 'banner',
    effect: { type: 'buff-allies' },
    text: 'Battlecry: your other minions gain +1 Attack.',
  },
  {
    id: 'comet-rider', name: 'Comet Rider', suit: 'star', kind: 'minion',
    cost: 4, atk: 5, hp: 3, swift: true, motif: 'comet',
    text: 'Swift. Arrives with its own weather.',
  },
  {
    id: 'dawn-paladin', name: 'Dawn Paladin', suit: 'star', kind: 'minion',
    cost: 5, atk: 4, hp: 6, guard: true, motif: 'paladin',
    effect: { type: 'heal', n: 3 },
    text: 'Guard. Battlecry: restore 3 Health to your hero.',
  },
  {
    id: 'lantern-chorus', name: 'Lantern Chorus', suit: 'star', kind: 'spell',
    cost: 3, motif: 'chorus',
    effect: { type: 'buff-board' },
    text: 'Give your minions +1/+1.',
  },
  {
    id: 'starfall', name: 'Starfall', suit: 'star', kind: 'spell',
    cost: 5, motif: 'starfall',
    effect: { type: 'damage-hero-draw' },
    text: 'Deal 4 damage to the enemy hero. Draw a card.',
  },
];

export const CARD_BY_ID = Object.fromEntries(CARD_POOL.map((c) => [c.id, c]));

// The token summoned by Grove Keeper. Not collectible, never in a deck.
export const SAPLING = {
  id: 'sapling', name: 'Sapling', suit: 'leaf', kind: 'minion',
  cost: 1, atk: 1, hp: 1, motif: 'sprout',
  text: 'A brave little lantern-tree.',
};

// Deck recipe: two copies of the cheap and mid cards, one of each finisher,
// 28 cards per hero. Both heroes bring the same lanterns to the duel; the
// seeded shuffle decides who draws what, so a seed fully determines a match.
const DECK_RECIPE = [
  ['cinder-imp', 2], ['ember-archer', 2], ['forge-brute', 1],
  ['phoenix-herald', 1], ['flame-lash', 2],
  ['tide-sprite', 2], ['mist-warden', 1], ['wave-rider', 2],
  ['frost-sage', 1], ['riptide', 1],
  ['leaf-sprout', 2], ['thorn-bear', 2], ['grove-keeper', 1],
  ['elder-oak', 1], ['renewal', 1],
  ['star-acolyte', 2], ['banner-bearer', 1], ['comet-rider', 1],
  ['dawn-paladin', 1], ['lantern-chorus', 1], ['starfall', 1],
];

export const DECK_SIZE = DECK_RECIPE.reduce((sum, [, n]) => sum + n, 0);

// Build one shuffled deck of card ids. `rng` is the match's seeded generator,
// so deck order is deterministic for a given seed.
export function buildDeck(rng) {
  const deck = [];
  for (const [id, copies] of DECK_RECIPE) {
    for (let i = 0; i < copies; i++) deck.push(id);
  }
  // Fisher–Yates with the seeded rng.
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
