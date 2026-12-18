// engine.js — the rules of Ember & Tide: Lantern Duel, with no DOM in sight.
//
// The whole match lives in one plain state object. Every mutation goes
// through the functions here and appends human-readable lines to state.log
// plus structured events to state.events (damage numbers, deaths, draws),
// which the renderer turns into floating text and sound. Because the engine
// never touches the canvas, the same code can be driven headlessly in Node
// to sanity-check full AI-vs-AI games.
//
// Rules in brief:
//   * Both heroes start at 30 Health with a 28-card deck and 4 cards in hand.
//   * At the start of your turn you draw a card (the very first turn of the
//     game excepted) and refill lantern energy: 3 on turn 1, +1 each turn,
//     capped at 6. Hand limit 7, board limit 4 minions per side.
//   * A minion cannot attack the turn it is played unless it is Swift, and
//     attacks at most once per turn. Frozen minions skip their next attack.
//   * Combat damage is simultaneous. Guard minions must be attacked first.
//   * Shield absorbs hero damage before Health does. Drawing from an empty
//     deck deals escalating fatigue damage (1, then 2, then 3, ...).
//   * Reduce the rival hero to 0 Health to win.

import { CARD_BY_ID, SAPLING, buildDeck } from './cards.js';

export const HERO_HP = 30;
export const BOARD_MAX = 4;
export const HAND_MAX = 7;
export const ENERGY_MAX = 6;

// mulberry32: a tiny deterministic PRNG. One stream per match drives deck
// shuffles and every random effect, so ?seed= fully determines a game.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const other = (side) => (side === 'player' ? 'enemy' : 'player');

function makeHero(name, deck) {
  return {
    name,
    hp: HERO_HP,
    maxHp: HERO_HP,
    shield: 0,
    energy: 0,
    maxEnergy: 0,
    turnCount: 0,
    fatigue: 0,
    deck,
    hand: [],
    board: [],
  };
}

// Create a fresh match. The player always takes the first turn.
export function createGame(seed) {
  const rng = mulberry32(seed);
  const state = {
    seed,
    rng,
    turn: 1, // round number, for display
    active: 'player',
    over: null, // null | 'win' | 'lose'
    nextUid: 1,
    log: [],
    events: [],
    stats: { turns: 1, damageDealt: 0, cardsPlayed: 0, minionsSummoned: 0 },
    player: makeHero('You', buildDeck(rng)),
    enemy: makeHero('Rival Keeper', buildDeck(rng)),
  };
  for (let i = 0; i < 4; i++) {
    drawCard(state, 'player', true);
    drawCard(state, 'enemy', true);
  }
  log(state, 'The lanterns are lit. Your move, Keeper.');
  beginTurn(state, 'player', true);
  return state;
}

export function log(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

function emit(state, event) {
  state.events.push(event);
}

// Drain pending animation/sound events (renderer calls this each frame).
export function takeEvents(state) {
  const events = state.events;
  state.events = [];
  return events;
}

// --- drawing, fatigue -------------------------------------------------------

export function drawCard(state, side, opening = false) {
  const hero = state[side];
  if (hero.deck.length === 0) {
    hero.fatigue += 1;
    log(state, `${hero.name} reach${side === 'player' ? '' : 'es'} for a card that is not there — ${hero.fatigue} fatigue damage.`);
    damageHero(state, side, hero.fatigue, 'fatigue');
    return null;
  }
  const id = hero.deck.pop();
  if (hero.hand.length >= HAND_MAX) {
    log(state, `${hero.name} hand is full — ${CARD_BY_ID[id].name} drifts away.`);
    emit(state, { type: 'burn', side, cardId: id });
    return null;
  }
  hero.hand.push(id);
  if (!opening) emit(state, { type: 'draw', side, cardId: id });
  return id;
}

// --- damage, healing, shield ------------------------------------------------

export function damageHero(state, side, amount, source = 'combat') {
  const hero = state[side];
  if (amount <= 0 || state.over) return;
  const absorbed = Math.min(hero.shield, amount);
  hero.shield -= absorbed;
  const through = amount - absorbed;
  hero.hp -= through;
  if (side === 'enemy' && source !== 'fatigue') state.stats.damageDealt += amount;
  emit(state, { type: 'hero-damage', side, amount, absorbed, source });
  checkGameOver(state);
}

export function healHero(state, side, amount) {
  const hero = state[side];
  const healed = Math.min(amount, hero.maxHp - hero.hp);
  hero.hp += healed;
  if (healed > 0) {
    log(state, `${hero.name} recover${side === 'player' ? '' : 's'} ${healed} Health.`);
    emit(state, { type: 'hero-heal', side, amount: healed });
  }
  return healed;
}

export function gainShield(state, side, amount) {
  const hero = state[side];
  hero.shield += amount;
  log(state, `${hero.name} gain${side === 'player' ? '' : 's'} ${amount} Shield.`);
  emit(state, { type: 'shield', side, amount });
}

export function damageMinion(state, side, minion, amount) {
  if (amount <= 0) return;
  minion.hp -= amount;
  if (side === 'enemy') state.stats.damageDealt += amount;
  emit(state, { type: 'minion-damage', side, uid: minion.uid, amount });
}

// Remove dead minions from both boards; returns how many died.
export function sweepDeaths(state) {
  let died = 0;
  for (const side of ['player', 'enemy']) {
    const hero = state[side];
    const dead = hero.board.filter((m) => m.hp <= 0);
    for (const m of dead) {
      log(state, `${m.name} is snuffed out.`);
      emit(state, { type: 'death', side, uid: m.uid, name: m.name });
      died++;
    }
    hero.board = hero.board.filter((m) => m.hp > 0);
  }
  return died;
}

export function checkGameOver(state) {
  if (state.over) return state.over;
  if (state.enemy.hp <= 0 && state.player.hp <= 0) {
    // Simultaneous lethal: the rival's lantern goes out first in the telling.
    state.over = 'win';
  } else if (state.enemy.hp <= 0) {
    state.over = 'win';
  } else if (state.player.hp <= 0) {
    state.over = 'lose';
  }
  if (state.over) {
    log(state, state.over === 'win' ? 'The rival lantern goes dark. You win the duel!' : 'Your lantern gutters out. The rival wins.');
    emit(state, { type: 'game-over', result: state.over });
  }
  return state.over;
}

// --- minions ----------------------------------------------------------------

export function summonMinion(state, side, card) {
  const hero = state[side];
  if (hero.board.length >= BOARD_MAX) return null;
  const minion = {
    uid: state.nextUid++,
    cardId: card.id,
    name: card.name,
    suit: card.suit,
    motif: card.motif,
    atk: card.atk,
    hp: card.hp,
    maxHp: card.hp,
    guard: !!card.guard,
    swift: !!card.swift,
    frozen: false,
    justPlayed: true,
    attacked: false,
  };
  hero.board.push(minion);
  if (side === 'player') state.stats.minionsSummoned++;
  emit(state, { type: 'summon', side, uid: minion.uid, cardId: card.id });
  return minion;
}

export function minionReady(minion) {
  return !minion.attacked && !minion.frozen && minion.atk > 0 &&
    (!minion.justPlayed || minion.swift);
}

export function findMinion(state, side, uid) {
  return state[side].board.find((m) => m.uid === uid) || null;
}

// Legal attack targets for `side`: Guard minions if any stand, else every
// enemy minion plus the hero. Targets are {kind:'hero'} or {kind:'minion',uid}.
export function legalTargets(state, side) {
  const foe = state[other(side)];
  const guards = foe.board.filter((m) => m.guard);
  if (guards.length > 0) return guards.map((m) => ({ kind: 'minion', uid: m.uid }));
  return [
    ...foe.board.map((m) => ({ kind: 'minion', uid: m.uid })),
    { kind: 'hero' },
  ];
}

export function isLegalTarget(state, side, target) {
  return legalTargets(state, side).some(
    (t) => t.kind === target.kind && t.uid === target.uid,
  );
}

// --- playing cards ------------------------------------------------------------

// Why a hand card cannot be played right now, or null when it can.
export function playBlockReason(state, side, handIndex) {
  const hero = state[side];
  const card = CARD_BY_ID[hero.hand[handIndex]];
  if (!card) return 'No such card.';
  if (state.over) return 'The duel is over.';
  if (state.active !== side) return 'Not your turn.';
  if (card.cost > hero.energy) return `Needs ${card.cost} lantern energy.`;
  if (card.kind === 'minion' && hero.board.length >= BOARD_MAX) {
    return 'Your board is full (4 minions).';
  }
  return null;
}

export function canPlay(state, side, handIndex) {
  return playBlockReason(state, side, handIndex) === null;
}

// Play the card at handIndex for `side`. Returns the card, or null if illegal.
export function playCard(state, side, handIndex) {
  if (!canPlay(state, side, handIndex)) return null;
  const hero = state[side];
  const card = CARD_BY_ID[hero.hand[handIndex]];
  hero.hand.splice(handIndex, 1);
  hero.energy -= card.cost;
  if (side === 'player') state.stats.cardsPlayed++;
  emit(state, { type: 'play', side, cardId: card.id });
  if (card.kind === 'minion') {
    const minion = summonMinion(state, side, card);
    log(state, `${hero.name} play${side === 'player' ? '' : 's'} ${card.name} (${card.atk}/${card.hp}).`);
    if (card.effect) resolveEffect(state, side, card.effect, minion);
  } else {
    log(state, `${hero.name} cast${side === 'player' ? '' : 's'} ${card.name}.`);
    resolveEffect(state, side, card.effect, null);
  }
  sweepDeaths(state);
  checkGameOver(state);
  return card;
}

function randomEnemyMinion(state, side) {
  const board = state[other(side)].board;
  if (board.length === 0) return null;
  return board[Math.floor(state.rng() * board.length)];
}

// Resolve a battlecry or spell effect. `source` is the minion just summoned
// (null for spells) so buffs can exclude the newcomer where the text says so.
export function resolveEffect(state, side, effect, source) {
  const foeSide = other(side);
  switch (effect.type) {
    case 'damage-random-enemy': {
      const target = randomEnemyMinion(state, side);
      if (target) {
        log(state, `${effect.n} damage strikes ${target.name}.`);
        damageMinion(state, foeSide, target, effect.n);
      } else {
        log(state, `${effect.n} damage strikes the ${state[foeSide].name === 'You' ? 'your' : 'rival'} hero.`);
        damageHero(state, foeSide, effect.n, 'effect');
      }
      break;
    }
    case 'damage-hero':
      damageHero(state, foeSide, effect.n, 'effect');
      break;
    case 'damage-all-enemy-minions': {
      const board = [...state[foeSide].board];
      if (board.length === 0) log(state, 'The riptide finds no one to drag.');
      for (const m of board) damageMinion(state, foeSide, m, effect.n);
      break;
    }
    case 'draw':
      for (let i = 0; i < effect.n; i++) drawCard(state, side);
      break;
    case 'heal':
      healHero(state, side, effect.n);
      break;
    case 'shield':
      gainShield(state, side, effect.n);
      break;
    case 'freeze-random-enemy': {
      const target = randomEnemyMinion(state, side);
      if (target) {
        target.frozen = true;
        log(state, `${target.name} is Frozen and will miss its next attack.`);
        emit(state, { type: 'freeze', side: foeSide, uid: target.uid });
      } else {
        log(state, 'The frost finds no minion to hold.');
      }
      break;
    }
    case 'summon-token': {
      const token = summonMinion(state, side, SAPLING);
      if (token) log(state, 'A 1/1 Sapling takes root beside them.');
      else log(state, 'No room for the Sapling to take root.');
      break;
    }
    case 'buff-allies': {
      let buffed = 0;
      for (const m of state[side].board) {
        if (source && m.uid === source.uid) continue;
        m.atk += 1;
        buffed++;
        emit(state, { type: 'buff', side, uid: m.uid });
      }
      log(state, buffed > 0 ? 'The banner lifts every ally: +1 Attack.' : 'The banner rises over an empty board.');
      break;
    }
    case 'buff-board': {
      for (const m of state[side].board) {
        m.atk += 1;
        m.hp += 1;
        m.maxHp += 1;
        emit(state, { type: 'buff', side, uid: m.uid });
      }
      log(state, state[side].board.length > 0
        ? 'Every lantern flares: your minions gain +1/+1.'
        : 'The chorus sings to an empty board.');
      break;
    }
    case 'heal-draw':
      healHero(state, side, 5);
      drawCard(state, side);
      break;
    case 'damage-hero-draw':
      damageHero(state, foeSide, 4, 'effect');
      drawCard(state, side);
      break;
    default:
      throw new Error(`unknown effect ${effect.type}`);
  }
}

// --- combat -------------------------------------------------------------------

// Attack with a ready minion. target: {kind:'hero'} | {kind:'minion', uid}.
// Returns true when the attack happened.
export function attack(state, side, attackerUid, target) {
  if (state.over || state.active !== side) return false;
  const attacker = findMinion(state, side, attackerUid);
  if (!attacker || !minionReady(attacker)) return false;
  if (!isLegalTarget(state, side, target)) return false;
  const foeSide = other(side);
  attacker.attacked = true;
  emit(state, { type: 'attack', side, uid: attackerUid, target });
  if (target.kind === 'hero') {
    log(state, `${attacker.name} strikes the ${foeSide === 'player' ? 'your' : 'rival'} hero for ${attacker.atk}.`);
    damageHero(state, foeSide, attacker.atk, 'combat');
  } else {
    const defender = findMinion(state, foeSide, target.uid);
    if (!defender) return false;
    log(state, `${attacker.name} clashes with ${defender.name}.`);
    // Simultaneous damage: both numbers land before anyone is swept away.
    damageMinion(state, foeSide, defender, attacker.atk);
    damageMinion(state, side, attacker, defender.atk);
  }
  sweepDeaths(state);
  checkGameOver(state);
  return true;
}

// --- turn flow ------------------------------------------------------------------

export function energyForTurn(turnCount) {
  return Math.min(2 + turnCount, ENERGY_MAX); // 3, 4, 5, then 6 for good
}

export function beginTurn(state, side, firstTurnOfGame = false) {
  const hero = state[side];
  state.active = side;
  hero.turnCount += 1;
  hero.maxEnergy = energyForTurn(hero.turnCount);
  hero.energy = hero.maxEnergy;
  for (const m of hero.board) {
    m.justPlayed = false;
    m.attacked = false;
  }
  if (!firstTurnOfGame) drawCard(state, side);
  emit(state, { type: 'turn', side, turn: state.turn });
}

export function endTurn(state, side) {
  if (state.over || state.active !== side) return false;
  // Frozen minions thaw once their owner has sat through a turn with them.
  for (const m of state[side].board) m.frozen = false;
  const next = other(side);
  if (next === 'player') {
    state.turn += 1;
    state.stats.turns = state.turn;
  }
  log(state, next === 'player' ? `— Turn ${state.turn}: your move. —` : '— The rival keeper takes their turn. —');
  beginTurn(state, next);
  return true;
}

// --- the rival's brain ------------------------------------------------------------
//
// aiNextAction returns ONE action at a time so the UI can animate each step
// with a pause: {type:'play', handIndex} | {type:'attack', uid, target} |
// {type:'end'}. The same function drives headless AI-vs-AI test games.
//
// Priorities: take lethal when it is on the table; play the most expensive
// affordable card (minions before spells at equal cost, holding board-clear
// spells for a board worth clearing); attack Guard when forced, take
// favourable trades (kill without dying, or trade up), otherwise go face.

function aiCardScore(state, side, card) {
  const foe = state[other(side)];
  let score = card.cost * 10;
  if (card.kind === 'minion') score += 6 + card.atk + card.hp;
  if (card.effect) {
    switch (card.effect.type) {
      case 'damage-all-enemy-minions':
        // Only worth it against a real board; otherwise hold the card.
        if (foe.board.length < 2) return -1;
        score += foe.board.length * 4;
        break;
      case 'buff-board':
        if (state[side].board.length === 0) return -1;
        score += state[side].board.length * 4;
        break;
      case 'heal-draw':
        if (state[side].hp > 24) score -= 8;
        break;
      case 'damage-hero':
      case 'damage-hero-draw': {
        const reach = card.effect.type === 'damage-hero' ? card.effect.n : 4;
        if (foe.hp + foe.shield <= reach) score += 1000; // lethal burn
        break;
      }
      default:
        break;
    }
  }
  return score;
}

function aiAttackChoice(state, side, attacker) {
  const foeSide = other(side);
  const foe = state[foeSide];
  const targets = legalTargets(state, side);
  const heroTarget = targets.find((t) => t.kind === 'hero');
  const minionTargets = targets
    .filter((t) => t.kind === 'minion')
    .map((t) => findMinion(state, foeSide, t.uid))
    .filter(Boolean);

  // Lethal: every ready attacker together can finish the hero (no Guard up).
  if (heroTarget) {
    const totalReady = state[side].board
      .filter(minionReady)
      .reduce((sum, m) => sum + m.atk, 0);
    if (totalReady >= foe.hp + foe.shield) return { kind: 'hero' };
  }

  // Favourable trade: kill a minion and live, preferring the biggest kill.
  let best = null;
  for (const defender of minionTargets) {
    const kills = attacker.atk >= defender.hp;
    const survives = defender.atk < attacker.hp;
    const value = defender.atk + defender.hp + (defender.guard ? 3 : 0);
    if (kills && survives && (!best || value > best.value)) {
      best = { uid: defender.uid, value };
    }
  }
  if (best) return { kind: 'minion', uid: best.uid };

  // Forced into a Guard, or a trade-up is available: hit the best target.
  if (!heroTarget || minionTargets.length > 0) {
    let trade = null;
    for (const defender of minionTargets) {
      const kills = attacker.atk >= defender.hp;
      const dies = defender.atk >= attacker.hp;
      const value = (defender.atk + defender.hp) - (attacker.atk + attacker.hp);
      if (kills && (!dies || value > 0) && (!trade || value > trade.value)) {
        trade = { uid: defender.uid, value };
      }
    }
    if (trade) return { kind: 'minion', uid: trade.uid };
    if (!heroTarget) {
      // Must attack a Guard: soften the weakest one.
      const weakest = [...minionTargets].sort((a, b) => a.hp - b.hp)[0];
      return { kind: 'minion', uid: weakest.uid };
    }
  }

  // Nothing better: go for the hero. Big minions trade down only rarely —
  // face damage is how lantern duels end.
  return { kind: 'hero' };
}

export function aiNextAction(state, side) {
  if (state.over || state.active !== side) return { type: 'end' };
  const hero = state[side];

  // 1. Play cards while something sensible is affordable.
  let bestIndex = -1;
  let bestScore = 0;
  hero.hand.forEach((id, i) => {
    if (!canPlay(state, side, i)) return;
    const score = aiCardScore(state, side, CARD_BY_ID[id]);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  });
  if (bestIndex >= 0) return { type: 'play', handIndex: bestIndex };

  // 2. Attack with each ready minion, biggest first.
  const ready = hero.board.filter(minionReady).sort((a, b) => b.atk - a.atk);
  if (ready.length > 0) {
    const attacker = ready[0];
    return { type: 'attack', uid: attacker.uid, target: aiAttackChoice(state, side, attacker) };
  }

  // 3. Nothing left to do.
  return { type: 'end' };
}

// Apply one AI action; returns the action taken (for logging/animation).
export function aiTakeStep(state, side) {
  const action = aiNextAction(state, side);
  if (action.type === 'play') playCard(state, side, action.handIndex);
  else if (action.type === 'attack') attack(state, side, action.uid, action.target);
  else endTurn(state, side);
  return action;
}
