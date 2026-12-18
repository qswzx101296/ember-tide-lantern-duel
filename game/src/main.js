// main.js — Ember & Tide: Lantern Duel, the interactive shell.
//
// Owns the canvas, screens (title / battle / victory / defeat), mouse and
// keyboard input, the rival's turn pacing, and the translation of engine
// events into floating numbers, particles and synthesized sound. All rules
// live in engine.js; all drawing lives in render.js.
//
// URL parameters:
//   ?seed=N                 deterministic duel (deck shuffles + random effects)
//   ?shot=title|battle|win|lose&seed=1
//                           staged, deterministic scenes for screenshots

import { CARD_BY_ID } from './cards.js';
import {
  createGame, playCard, playBlockReason, attack, endTurn, aiTakeStep,
  legalTargets, minionReady, takeEvents, summonMinion, mulberry32,
} from './engine.js';
import {
  W, H, LAYOUT, drawTitle, drawBattle, drawEnd,
  handCardPose, boardCardRect, pointInRect, pointInCircle, pointInCard,
} from './render.js';
import { sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const seedParam = Number.parseInt(params.get('seed') || '', 10);
let seed = Number.isFinite(seedParam) ? seedParam : 20261218;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

// Fit the 1280x720 stage into the window while keeping its aspect ratio.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// --- UI state -------------------------------------------------------------------

const ui = {
  screen: 'title', // 'title' | 'battle' | 'end'
  state: createGame(seed),
  hover: null, // 'start' | 'again' | 'endTurn' | 'mute'
  hoverHand: -1,
  selectedUid: null,
  targetUids: new Set(),
  targetHero: null,
  aiBusy: false,
  nextAiAt: 0,
  muted: false,
  message: { text: '', t: 0 },
  banner: { text: '', t: 0, total: 1.4 },
  floaters: [],
  particles: [],
  embers: [],
  lunges: {},
  cardShake: {},
  handShake: {},
  shake: { t: 0, mag: 0 },
};

// Rising embers for the title/end skies, seeded so screenshots are stable.
const emberRng = mulberry32(0xE3B3);
for (let i = 0; i < 46; i++) {
  ui.embers.push({
    x: emberRng() * W,
    y: emberRng() * H,
    r: 1 + emberRng() * 2.4,
    vy: 14 + emberRng() * 30,
    vx: (emberRng() - 0.5) * 12,
    alpha: 0.25 + emberRng() * 0.55,
    color: ['#ffb35c', '#ffd76a', '#f0762e', '#ffe9a3'][i % 4],
  });
}

function showBanner(text, seconds = 1.4) {
  ui.banner = { text, t: seconds, total: seconds };
}

function showMessage(text) {
  ui.message = { text, t: 2.2 };
}

function invalid(text, handIndex = -1) {
  showMessage(text);
  sfx.invalid();
  ui.shake = { t: 0.28, mag: 3 };
  if (handIndex >= 0) ui.handShake[handIndex] = 0.35;
}

function floater(x, y, text, color, size = 27) {
  ui.floaters.push({ x, y, text, color, size, t: 1.15, vy: -46 });
}

function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const speed = 50 + Math.random() * 130;
    ui.particles.push({
      x, y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 40,
      r: 2 + Math.random() * 3,
      color,
      t: 0.55 + Math.random() * 0.4,
    });
  }
}

// Last known on-screen position of each minion, so damage/death effects
// still land in the right place after the engine sweeps the dead away.
const minionPos = new Map();
function refreshMinionPos() {
  for (const side of ['player', 'enemy']) {
    ui.state[side].board.forEach((minion, i) => {
      const r = boardCardRect(side, i);
      minionPos.set(minion.uid, { x: r.x + r.w / 2, y: r.y + r.h / 2, side });
    });
  }
}

function heroPos(side) {
  const c = side === 'player' ? LAYOUT.playerHero : LAYOUT.enemyHero;
  return { x: c.x, y: c.y };
}

// Turn engine events into sound, floating numbers and particles.
function processEvents() {
  refreshMinionPos();
  for (const ev of takeEvents(ui.state)) {
    switch (ev.type) {
      case 'play': {
        const card = CARD_BY_ID[ev.cardId];
        if (card && card.kind === 'spell') sfx.spell();
        else sfx.playCard();
        break;
      }
      case 'attack': {
        sfx.attack();
        const from = minionPos.get(ev.uid);
        const to = ev.target.kind === 'hero'
          ? heroPos(ev.side === 'player' ? 'enemy' : 'player')
          : minionPos.get(ev.target.uid);
        if (from && to) {
          ui.lunges[ev.uid] = {
            dx: (to.x - from.x) * 0.32,
            dy: (to.y - from.y) * 0.32,
            t: 0.42,
            total: 0.42,
          };
        }
        break;
      }
      case 'hero-damage': {
        const p = heroPos(ev.side);
        sfx.hit();
        ui.shake = { t: 0.3, mag: ev.side === 'player' ? 5 : 3 };
        floater(p.x, p.y - 66, `-${ev.amount}`, ev.absorbed >= ev.amount ? '#bfe6f7' : '#ff7a5c', 30);
        burst(p.x, p.y, '#f0762e', 14);
        break;
      }
      case 'minion-damage': {
        const p = minionPos.get(ev.uid) || { x: 640, y: 330 };
        floater(p.x, p.y - 58, `-${ev.amount}`, '#ffb35c', 26);
        burst(p.x, p.y, '#ffd76a', 9);
        break;
      }
      case 'hero-heal': {
        const p = heroPos(ev.side);
        sfx.heal();
        floater(p.x, p.y - 66, `+${ev.amount}`, '#9fe8a8', 28);
        burst(p.x, p.y, '#74c365', 12);
        break;
      }
      case 'shield': {
        const p = heroPos(ev.side);
        sfx.shield();
        floater(p.x, p.y - 66, `+${ev.amount} Shield`, '#bfe6f7', 22);
        break;
      }
      case 'freeze': {
        const p = minionPos.get(ev.uid) || { x: 640, y: 330 };
        sfx.freeze();
        floater(p.x, p.y - 58, 'FROZEN', '#bfe6f7', 21);
        burst(p.x, p.y, '#bfe6f7', 12);
        break;
      }
      case 'buff': {
        const p = minionPos.get(ev.uid);
        if (p) {
          floater(p.x, p.y - 58, '+1', '#ffd76a', 22);
          burst(p.x, p.y, '#e8b93c', 8);
        }
        break;
      }
      case 'death': {
        const p = minionPos.get(ev.uid) || { x: 640, y: 330 };
        sfx.death();
        burst(p.x, p.y, '#c9d4f5', 22);
        floater(p.x, p.y - 40, 'snuffed', '#c9d4f5', 19);
        break;
      }
      case 'draw':
        if (ev.side === 'player') sfx.draw();
        break;
      case 'summon': {
        const p = minionPos.get(ev.uid);
        if (p) burst(p.x, p.y + 40, '#ffd76a', 10);
        break;
      }
      case 'turn':
        if (ev.side === 'player' && ui.screen === 'battle' && !ui.state.over) {
          showBanner(`Turn ${ui.state.turn} — Your Move`);
          sfx.turn();
        }
        break;
      case 'game-over':
        if (ev.result === 'win') sfx.win();
        else sfx.lose();
        break;
      default:
        break;
    }
  }
  refreshMinionPos();
  if (ui.state.over && ui.screen === 'battle') {
    // Let the final blow land before the verdict panel arrives.
    setTimeout(() => {
      if (ui.screen === 'battle') ui.screen = 'end';
    }, 1100);
  }
}

// --- game flow --------------------------------------------------------------------

function newGame(newSeed) {
  seed = newSeed;
  ui.state = createGame(seed);
  ui.selectedUid = null;
  ui.targetUids = new Set();
  ui.targetHero = null;
  ui.hoverHand = -1;
  ui.aiBusy = false;
  ui.floaters = [];
  ui.particles = [];
  ui.lunges = {};
  takeEvents(ui.state);
  refreshMinionPos();
}

function startDuel() {
  newGame(seed);
  ui.screen = 'battle';
  showBanner('Turn 1 — Your Move');
  sfx.turn();
}

function playAgain() {
  newGame(seed + 1);
  ui.screen = 'battle';
  showBanner('Turn 1 — Your Move');
  sfx.turn();
}

function updateTargets() {
  ui.targetUids = new Set();
  ui.targetHero = null;
  if (!ui.selectedUid) return;
  for (const target of legalTargets(ui.state, 'player')) {
    if (target.kind === 'hero') ui.targetHero = 'enemy';
    else ui.targetUids.add(target.uid);
  }
}

function tryPlayHand(index) {
  const state = ui.state;
  if (state.active !== 'player' || ui.aiBusy || state.over) return;
  const reason = playBlockReason(state, 'player', index);
  if (reason) {
    invalid(reason, index);
    return;
  }
  ui.selectedUid = null;
  updateTargets();
  playCard(state, 'player', index);
  ui.hoverHand = -1;
  processEvents();
}

function tryEndTurn() {
  const state = ui.state;
  if (state.active !== 'player' || ui.aiBusy || state.over) return;
  ui.selectedUid = null;
  updateTargets();
  sfx.click();
  endTurn(state, 'player');
  processEvents();
  if (!state.over) {
    ui.aiBusy = true;
    ui.nextAiAt = performance.now() + 800;
    showBanner('Rival Turn', 1.1);
  }
}

// One rival action per beat, so the player can follow the whole turn.
function stepAi(now) {
  if (!ui.aiBusy || now < ui.nextAiAt) return;
  const state = ui.state;
  const action = aiTakeStep(state, 'enemy');
  processEvents();
  if (state.over || action.type === 'end') {
    ui.aiBusy = false;
  } else {
    ui.nextAiAt = now + 780;
  }
}

// --- input --------------------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

function handIndexAt(px, py) {
  const hand = ui.state.player.hand;
  // Topmost first: the hovered card, then right-to-left over the fan.
  const order = hand.map((_, i) => i).sort((a, b) =>
    (a === ui.hoverHand ? 1 : 0) - (b === ui.hoverHand ? 1 : 0) || b - a);
  for (const i of order) {
    const pose = handCardPose(i, hand.length, i === ui.hoverHand);
    if (pointInCard(px, py, pose, LAYOUT.handCard.w, LAYOUT.handCard.h)) return i;
  }
  return -1;
}

function boardMinionAt(px, py, side) {
  const board = ui.state[side].board;
  for (let i = 0; i < board.length; i++) {
    if (pointInRect(px, py, boardCardRect(side, i))) return board[i];
  }
  return null;
}

canvas.addEventListener('mousemove', (event) => {
  const { x, y } = canvasPoint(event);
  ui.hover = null;
  if (pointInCircle(x, y, LAYOUT.mute)) ui.hover = 'mute';
  else if (ui.screen === 'title' && pointInRect(x, y, LAYOUT.start)) ui.hover = 'start';
  else if (ui.screen === 'end' && pointInRect(x, y, LAYOUT.again)) ui.hover = 'again';
  else if (ui.screen === 'battle' && pointInRect(x, y, LAYOUT.endTurn)) ui.hover = 'endTurn';
  ui.hoverHand = ui.screen === 'battle' ? handIndexAt(x, y) : -1;
  canvas.style.cursor = ui.hover || ui.hoverHand >= 0 ? 'pointer' : 'default';
});

canvas.addEventListener('mouseleave', () => {
  ui.hover = null;
  ui.hoverHand = -1;
});

canvas.addEventListener('click', (event) => {
  sfx.unlock();
  const { x, y } = canvasPoint(event);
  if (pointInCircle(x, y, LAYOUT.mute)) {
    ui.muted = sfx.toggleMute();
    if (!ui.muted) sfx.click();
    return;
  }
  if (ui.screen === 'title') {
    if (pointInRect(x, y, LAYOUT.start)) {
      sfx.click();
      startDuel();
    }
    return;
  }
  if (ui.screen === 'end') {
    if (pointInRect(x, y, LAYOUT.again)) {
      sfx.click();
      playAgain();
    }
    return;
  }
  // Battle.
  const state = ui.state;
  if (state.over || ui.aiBusy || state.active !== 'player') return;
  if (pointInRect(x, y, LAYOUT.endTurn)) {
    tryEndTurn();
    return;
  }
  const handIndex = handIndexAt(x, y);
  if (handIndex >= 0) {
    tryPlayHand(handIndex);
    return;
  }
  const own = boardMinionAt(x, y, 'player');
  if (own) {
    if (ui.selectedUid === own.uid) {
      ui.selectedUid = null;
      updateTargets();
      sfx.click();
    } else if (minionReady(own)) {
      ui.selectedUid = own.uid;
      updateTargets();
      sfx.select();
    } else if (own.frozen) {
      ui.cardShake[own.uid] = 0.35;
      invalid(`${own.name} is Frozen and cannot attack.`);
    } else if (own.justPlayed && !own.swift) {
      ui.cardShake[own.uid] = 0.35;
      invalid(`${own.name} just arrived — it attacks next turn (Swift minions strike at once).`);
    } else {
      ui.cardShake[own.uid] = 0.35;
      invalid(`${own.name} has already attacked this turn.`);
    }
    return;
  }
  if (ui.selectedUid) {
    const foe = boardMinionAt(x, y, 'enemy');
    if (foe) {
      if (ui.targetUids.has(foe.uid)) {
        const attacker = ui.selectedUid;
        ui.selectedUid = null;
        updateTargets();
        attack(state, 'player', attacker, { kind: 'minion', uid: foe.uid });
        processEvents();
      } else {
        ui.cardShake[foe.uid] = 0.35;
        invalid('A Guard minion must be attacked first.');
      }
      return;
    }
    if (pointInCircle(x, y, { ...LAYOUT.enemyHero, r: LAYOUT.enemyHero.r + 8 })) {
      if (ui.targetHero === 'enemy') {
        const attacker = ui.selectedUid;
        ui.selectedUid = null;
        updateTargets();
        attack(state, 'player', attacker, { kind: 'hero' });
        processEvents();
      } else {
        invalid('A Guard minion must be attacked first.');
      }
      return;
    }
    ui.selectedUid = null;
    updateTargets();
  }
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  sfx.unlock();
  if (key === 'm') {
    ui.muted = sfx.toggleMute();
    if (!ui.muted) sfx.click();
    return;
  }
  if (ui.screen === 'title') {
    if (key === 'enter' || key === ' ') {
      event.preventDefault();
      startDuel();
    }
    return;
  }
  if (ui.screen === 'end') {
    if (key === 'r' || key === 'enter') playAgain();
    return;
  }
  // Battle keys.
  if (key >= '1' && key <= '7') {
    const index = Number(key) - 1;
    if (index < ui.state.player.hand.length) tryPlayHand(index);
  } else if (key === 'e' || key === 'enter') {
    tryEndTurn();
  } else if (key === 'escape') {
    ui.selectedUid = null;
    updateTargets();
  }
});

// --- staged screenshot scenes ---------------------------------------------------------
//
// ?shot=… builds a rich, deterministic mid-game (or end) scene directly on
// the engine state, so screenshots show real cards, boards and chrome.

function stageMinion(state, side, cardId, patch = {}) {
  const minion = summonMinion(state, side, CARD_BY_ID[cardId]);
  Object.assign(minion, { justPlayed: false, attacked: false }, patch);
  return minion;
}

function stageBattle() {
  const state = createGame(seed);
  state.turn = 5;
  state.stats = { turns: 5, damageDealt: 21, cardsPlayed: 9, minionsSummoned: 6 };
  state.active = 'player';
  Object.assign(state.player, {
    hp: 24, shield: 3, energy: 4, maxEnergy: 6, turnCount: 5,
    hand: ['flame-lash', 'wave-rider', 'thorn-bear', 'renewal', 'star-acolyte', 'comet-rider'],
  });
  Object.assign(state.enemy, {
    hp: 19, shield: 2, energy: 2, maxEnergy: 6, turnCount: 4,
    hand: ['forge-brute', 'riptide', 'dawn-paladin', 'cinder-imp', 'starfall'],
  });
  state.player.deck = state.player.deck.slice(0, 14);
  state.enemy.deck = state.enemy.deck.slice(0, 13);
  stageMinion(state, 'player', 'ember-archer');
  stageMinion(state, 'player', 'thorn-bear', { hp: 4 });
  stageMinion(state, 'player', 'tide-sprite', { attacked: true });
  stageMinion(state, 'enemy', 'mist-warden');
  stageMinion(state, 'enemy', 'forge-brute', { hp: 3 });
  stageMinion(state, 'enemy', 'wave-rider', { frozen: true });
  state.log = [
    'Rival Keeper plays Wave Rider (4/3).',
    'Frost Sage is snuffed out.',
    '— Turn 5: your move. —',
    'Ember Archer is ready. A Guard blocks the rival hero.',
  ];
  return state;
}

function stageEnd(won) {
  const state = stageBattle();
  state.over = won ? 'win' : 'lose';
  state.turn = won ? 9 : 8;
  state.stats = won
    ? { turns: 9, damageDealt: 47, cardsPlayed: 18, minionsSummoned: 11 }
    : { turns: 8, damageDealt: 31, cardsPlayed: 15, minionsSummoned: 9 };
  state.player.hp = won ? 17 : 0;
  state.player.shield = won ? 2 : 0;
  state.enemy.hp = won ? 0 : 12;
  state.enemy.shield = 0;
  state.log.push(won
    ? 'The rival lantern goes dark. You win the duel!'
    : 'Your lantern gutters out. The rival wins.');
  return state;
}

if (shot === 'title') {
  ui.screen = 'title';
} else if (shot === 'battle') {
  ui.state = stageBattle();
  ui.screen = 'battle';
} else if (shot === 'win' || shot === 'lose') {
  ui.state = stageEnd(shot === 'win');
  ui.screen = 'end';
}
takeEvents(ui.state);
refreshMinionPos();

// --- main loop ---------------------------------------------------------------------------

let lastTime = performance.now();
const shotFrozen = Boolean(shot);

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = shotFrozen ? 2.35 : now / 1000;

  if (!shotFrozen) {
    stepAi(now);
    // Timers and transient effects.
    if (ui.banner.t > 0) ui.banner.t -= dt;
    if (ui.message.t > 0) ui.message.t -= dt;
    if (ui.shake.t > 0) ui.shake.t -= dt;
    for (const f of ui.floaters) {
      f.t -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.92;
    }
    ui.floaters = ui.floaters.filter((f) => f.t > 0);
    for (const p of ui.particles) {
      p.t -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
    }
    ui.particles = ui.particles.filter((p) => p.t > 0);
    for (const uid of Object.keys(ui.lunges)) {
      const lunge = ui.lunges[uid];
      lunge.t -= dt;
      const k = 1 - Math.max(0, lunge.t) / lunge.total;
      lunge.k = Math.sin(Math.min(1, k) * Math.PI);
      if (lunge.t <= 0) delete ui.lunges[uid];
    }
    for (const uid of Object.keys(ui.cardShake)) {
      ui.cardShake[uid] -= dt;
      if (ui.cardShake[uid] <= 0) delete ui.cardShake[uid];
    }
    for (const i of Object.keys(ui.handShake)) {
      ui.handShake[i] -= dt;
      if (ui.handShake[i] <= 0) delete ui.handShake[i];
    }
    for (const e of ui.embers) {
      e.y -= e.vy * dt;
      e.x += e.vx * dt + Math.sin(now / 700 + e.y / 60) * 0.25;
      if (e.y < -6) {
        e.y = H + 6;
        e.x = Math.random() * W;
      }
    }
  }

  if (ui.screen === 'title') drawTitle(ctx, ui, time);
  else if (ui.screen === 'end') drawEnd(ctx, ui, time);
  else drawBattle(ctx, ui, time);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for headless checks and curious keepers.
window.__emberTide = { ui, startDuel, playAgain };
