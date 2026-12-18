// render.js — all drawing for Ember & Tide: Lantern Duel.
//
// Everything on screen is vector-drawn on a 1280x720 canvas: the festival
// table, lanterns, heroes, card frames and per-card motif illustrations.
// There are no image, font or network assets. This module also owns the
// layout geometry (where heroes, boards, hands and buttons sit) and exports
// it, so main.js hit-tests against exactly the rectangles drawn here.

import { SUITS, CARD_BY_ID } from './cards.js';
import { BOARD_MAX, minionReady } from './engine.js';

export const W = 1280;
export const H = 720;

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

// --- layout -----------------------------------------------------------------

export const LAYOUT = {
  enemyHero: { x: 118, y: 112, r: 54 },
  playerHero: { x: 118, y: 592, r: 54 },
  enemyDeck: { x: 1162, y: 112, w: 78, h: 108 },
  playerDeck: { x: 1162, y: 592, w: 78, h: 108 },
  boardCard: { w: 132, h: 172 },
  boardY: { enemy: 224, player: 436 },
  handCard: { w: 134, h: 186 },
  endTurn: { x: 1082, y: 324, w: 160, h: 62 },
  mute: { x: 1052, y: 42, r: 21 },
  start: { x: 490, y: 468, w: 300, h: 68 },
  again: { x: 490, y: 520, w: 300, h: 64 },
};

export function boardSlotCenter(index) {
  return 640 + (index - (BOARD_MAX - 1) / 2) * 150;
}

export function boardCardRect(side, index) {
  const { w, h } = LAYOUT.boardCard;
  return { x: boardSlotCenter(index) - w / 2, y: LAYOUT.boardY[side] - h / 2, w, h };
}

// Fan geometry for the player's hand: returns centre, rotation and scale
// for card i of n. Hovered/selected cards rise and straighten.
export function handCardPose(i, n, raised) {
  const mid = (n - 1) / 2;
  const spacing = n <= 1 ? 0 : Math.min(118, 780 / n);
  const x = 640 + (i - mid) * spacing;
  const y = 608 + Math.abs(i - mid) * 4 - (raised ? 56 : 0);
  return {
    x,
    y,
    rot: raised ? 0 : (i - mid) * 0.04,
    scale: raised ? 1.14 : 1,
  };
}

export function enemyHandPose(i, n) {
  const mid = (n - 1) / 2;
  return { x: 640 + (i - mid) * 56, y: 58, rot: (i - mid) * 0.06 };
}

export function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function pointInCircle(px, py, c) {
  return (px - c.x) ** 2 + (py - c.y) ** 2 <= c.r ** 2;
}

// Is (px,py) inside a rotated card centred at pose with size w x h?
export function pointInCard(px, py, pose, w, h) {
  const scale = pose.scale || 1;
  const dx = px - pose.x;
  const dy = py - pose.y;
  const cos = Math.cos(-pose.rot);
  const sin = Math.sin(-pose.rot);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  return Math.abs(lx) <= (w * scale) / 2 && Math.abs(ly) <= (h * scale) / 2;
}

// --- small drawing helpers ----------------------------------------------------

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function text(ctx, str, x, y, font, color, align = 'center', baseline = 'middle') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

function shadowed(ctx, draw, blur = 14, offsetY = 6, color = 'rgba(0,0,0,0.45)') {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = offsetY;
  draw();
  ctx.restore();
}

// Wrap `str` to lines of at most maxWidth in the current font.
function wrapText(ctx, str, maxWidth) {
  const words = str.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// --- suit icons & card motifs -------------------------------------------------

export function drawSuitIcon(ctx, suit, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (suit === 'ember') {
    // Flame teardrop with a licking tip.
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.75, -s * 0.25, s * 0.62, s * 0.45, 0, s * 0.85);
    ctx.bezierCurveTo(-s * 0.62, s * 0.45, -s * 0.75, -s * 0.25, 0, -s);
    ctx.fill();
  } else if (suit === 'tide') {
    // Two stacked wave crests.
    ctx.lineWidth = s * 0.34;
    ctx.lineCap = 'round';
    for (const dy of [-s * 0.42, s * 0.38]) {
      ctx.beginPath();
      ctx.moveTo(-s, dy);
      ctx.bezierCurveTo(-s * 0.45, dy - s * 0.62, -s * 0.1, dy + s * 0.5, s * 0.35, dy);
      ctx.bezierCurveTo(s * 0.65, dy - s * 0.4, s * 0.85, dy - s * 0.25, s, dy);
      ctx.stroke();
    }
  } else if (suit === 'leaf') {
    // Leaf with a centre vein.
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.bezierCurveTo(s * 0.95, -s * 0.35, s * 0.8, s * 0.7, 0, s);
    ctx.bezierCurveTo(-s * 0.8, s * 0.7, -s * 0.95, -s * 0.35, 0, -s);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = s * 0.14;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.8);
    ctx.lineTo(0, s * 0.85);
    ctx.stroke();
  } else {
    // Four-point star.
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const rad = i % 2 === 0 ? s : s * 0.34;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawLantern(ctx, x, y, s, glowColor, bodyColor, flicker = 0) {
  const glow = ctx.createRadialGradient(x, y, 2, x, y, s * 2.6);
  glow.addColorStop(0, glowColor);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  circle(ctx, x, y, s * 2.6);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.78, s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,0,0.55)';
  ctx.lineWidth = Math.max(1, s * 0.07);
  for (const f of [-0.5, -0.25, 0, 0.25, 0.5]) {
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.abs(s * 0.78 * Math.cos(f * Math.PI * 0.9)) + 1, s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#5a3a14';
  ctx.fillRect(-s * 0.34, -s * 1.14, s * 0.68, s * 0.2);
  ctx.fillRect(-s * 0.34, s * 0.94, s * 0.68, s * 0.2);
  // Flame heart.
  const fl = 1 + flicker * 0.12;
  ctx.fillStyle = '#fff2c4';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.08, s * 0.2 * fl, s * 0.34 * fl, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Per-card vector illustration inside the art window. `s` is a unit size;
// every motif is a handful of shapes in the suit palette over a deep backdrop.
function drawMotif(ctx, motif, suit, cx, cy, s) {
  const pal = SUITS[suit];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const bright = pal.bright;
  const pale = pal.pale;
  switch (motif) {
    case 'imp': {
      drawSuitIcon(ctx, 'ember', 0, s * 0.15, s * 0.95, bright);
      drawSuitIcon(ctx, 'ember', 0, s * 0.32, s * 0.5, pale);
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.13;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * s * 0.42, -s * 0.55);
        ctx.quadraticCurveTo(dir * s * 0.95, -s * 0.95, dir * s * 0.8, -s * 0.3);
        ctx.stroke();
      }
      ctx.fillStyle = '#2a0d05';
      circle(ctx, -s * 0.2, s * 0.12, s * 0.09); ctx.fill();
      circle(ctx, s * 0.2, s * 0.12, s * 0.09); ctx.fill();
      break;
    }
    case 'archer': {
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.14;
      ctx.beginPath();
      ctx.arc(-s * 0.25, 0, s * 0.85, -Math.PI * 0.62, Math.PI * 0.62);
      ctx.stroke();
      ctx.lineWidth = s * 0.05;
      ctx.beginPath();
      ctx.moveTo(-s * 0.25 + Math.cos(-Math.PI * 0.62) * s * 0.85, Math.sin(-Math.PI * 0.62) * s * 0.85);
      ctx.lineTo(-s * 0.25 + Math.cos(Math.PI * 0.62) * s * 0.85, Math.sin(Math.PI * 0.62) * s * 0.85);
      ctx.stroke();
      ctx.strokeStyle = bright;
      ctx.lineWidth = s * 0.11;
      ctx.beginPath();
      ctx.moveTo(-s * 0.75, 0);
      ctx.lineTo(s * 0.85, 0);
      ctx.stroke();
      drawSuitIcon(ctx, 'ember', s * 0.95, 0, s * 0.34, bright);
      break;
    }
    case 'brute': {
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.18;
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, s * 0.85);
      ctx.lineTo(s * 0.35, -s * 0.2);
      ctx.stroke();
      ctx.fillStyle = bright;
      rr(ctx, -s * 0.05, -s * 0.95, s * 1.05, s * 0.62, s * 0.1);
      ctx.fill();
      ctx.fillStyle = pale;
      rr(ctx, s * 0.62, -s * 0.88, s * 0.3, s * 0.48, s * 0.06);
      ctx.fill();
      drawSuitIcon(ctx, 'ember', -s * 0.62, -s * 0.62, s * 0.3, bright);
      break;
    }
    case 'phoenix': {
      for (const dir of [-1, 1]) {
        ctx.fillStyle = bright;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.1);
        ctx.quadraticCurveTo(dir * s * 1.25, -s * 0.95, dir * s * 1.05, s * 0.25);
        ctx.quadraticCurveTo(dir * s * 0.55, -s * 0.05, 0, s * 0.45);
        ctx.fill();
        ctx.fillStyle = pale;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.3);
        ctx.quadraticCurveTo(dir * s * 0.8, -s * 0.35, dir * s * 0.72, s * 0.42);
        ctx.quadraticCurveTo(dir * s * 0.35, s * 0.2, 0, s * 0.55);
        ctx.fill();
      }
      drawSuitIcon(ctx, 'ember', 0, -s * 0.1, s * 0.62, pale);
      ctx.strokeStyle = bright;
      ctx.lineWidth = s * 0.12;
      for (const dx of [-0.3, 0, 0.3]) {
        ctx.beginPath();
        ctx.moveTo(dx * s, s * 0.55);
        ctx.quadraticCurveTo(dx * s * 1.6, s * 0.95, dx * s * 2.1, s * 0.8);
        ctx.stroke();
      }
      break;
    }
    case 'lash': {
      ctx.strokeStyle = bright;
      ctx.lineWidth = s * 0.16;
      ctx.beginPath();
      ctx.moveTo(-s * 0.95, s * 0.8);
      ctx.bezierCurveTo(-s * 0.2, -s * 0.7, s * 0.55, s * 0.55, s * 0.8, -s * 0.55);
      ctx.stroke();
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.07;
      ctx.beginPath();
      ctx.moveTo(-s * 0.95, s * 0.95);
      ctx.bezierCurveTo(-s * 0.1, -s * 0.45, s * 0.62, s * 0.7, s * 0.92, -s * 0.4);
      ctx.stroke();
      drawSuitIcon(ctx, 'ember', s * 0.85, -s * 0.72, s * 0.36, bright);
      drawSuitIcon(ctx, 'ember', -s * 0.55, -s * 0.5, s * 0.24, pale);
      break;
    }
    case 'sprite': {
      ctx.fillStyle = bright;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.95);
      ctx.bezierCurveTo(s * 0.7, -s * 0.1, s * 0.62, s * 0.55, 0, s * 0.8);
      ctx.bezierCurveTo(-s * 0.62, s * 0.55, -s * 0.7, -s * 0.1, 0, -s * 0.95);
      ctx.fill();
      ctx.fillStyle = pale;
      circle(ctx, -s * 0.2, s * 0.28, s * 0.13); ctx.fill();
      for (const dir of [-1, 1]) {
        ctx.strokeStyle = pale;
        ctx.lineWidth = s * 0.11;
        ctx.beginPath();
        ctx.moveTo(dir * s * 0.5, -s * 0.1);
        ctx.quadraticCurveTo(dir * s * 1.15, -s * 0.55, dir * s * 1.05, s * 0.15);
        ctx.stroke();
      }
      break;
    }
    case 'warden': {
      ctx.fillStyle = bright;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.95);
      ctx.lineTo(s * 0.78, -s * 0.62);
      ctx.quadraticCurveTo(s * 0.78, s * 0.45, 0, s * 0.95);
      ctx.quadraticCurveTo(-s * 0.78, s * 0.45, -s * 0.78, -s * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.1;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.78);
      ctx.lineTo(s * 0.6, -s * 0.5);
      ctx.quadraticCurveTo(s * 0.6, s * 0.38, 0, s * 0.76);
      ctx.quadraticCurveTo(-s * 0.6, s * 0.38, -s * 0.6, -s * 0.5);
      ctx.closePath();
      ctx.stroke();
      drawSuitIcon(ctx, 'tide', 0, 0, s * 0.42, pale);
      break;
    }
    case 'rider': {
      ctx.strokeStyle = bright;
      ctx.lineWidth = s * 0.3;
      ctx.beginPath();
      ctx.moveTo(-s * 1.05, s * 0.55);
      ctx.bezierCurveTo(-s * 0.4, -s * 0.75, s * 0.55, -s * 0.8, s * 0.95, s * 0.05);
      ctx.stroke();
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.13;
      ctx.beginPath();
      ctx.moveTo(-s * 1.05, s * 0.82);
      ctx.bezierCurveTo(-s * 0.3, -s * 0.35, s * 0.6, -s * 0.4, s * 1.05, s * 0.35);
      ctx.stroke();
      drawSuitIcon(ctx, 'star', s * 0.55, -s * 0.72, s * 0.3, pale);
      circle(ctx, -s * 0.62, s * 0.28, s * 0.12);
      ctx.fillStyle = pale;
      ctx.fill();
      break;
    }
    case 'sage': {
      ctx.fillStyle = bright;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.52, -s * 0.15);
      ctx.lineTo(s * 0.3, s * 0.9);
      ctx.lineTo(-s * 0.3, s * 0.9);
      ctx.lineTo(-s * 0.52, -s * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pale;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.26, -s * 0.1);
      ctx.lineTo(0, s * 0.9);
      ctx.lineTo(-s * 0.26, -s * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.08;
      for (const [dx, dy] of [[-0.85, -0.5], [0.85, -0.35], [-0.8, 0.45], [0.82, 0.6]]) {
        ctx.beginPath();
        ctx.moveTo(dx * s - s * 0.14, dy * s);
        ctx.lineTo(dx * s + s * 0.14, dy * s);
        ctx.moveTo(dx * s, dy * s - s * 0.14);
        ctx.lineTo(dx * s, dy * s + s * 0.14);
        ctx.stroke();
      }
      break;
    }
    case 'riptide': {
      ctx.strokeStyle = bright;
      for (let i = 0; i < 3; i++) {
        ctx.lineWidth = s * (0.22 - i * 0.05);
        ctx.beginPath();
        ctx.arc(0, 0, s * (0.92 - i * 0.3), i * 0.9, i * 0.9 + Math.PI * 1.35);
        ctx.stroke();
      }
      ctx.fillStyle = pale;
      circle(ctx, 0, 0, s * 0.14);
      ctx.fill();
      break;
    }
    case 'sprout': {
      ctx.strokeStyle = bright;
      ctx.lineWidth = s * 0.16;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.95);
      ctx.quadraticCurveTo(s * 0.08, s * 0.2, 0, -s * 0.25);
      ctx.stroke();
      ctx.save();
      ctx.translate(-s * 0.42, -s * 0.42);
      ctx.rotate(-0.7);
      drawSuitIcon(ctx, 'leaf', 0, 0, s * 0.55, bright);
      ctx.restore();
      ctx.save();
      ctx.translate(s * 0.42, -s * 0.55);
      ctx.rotate(0.7);
      drawSuitIcon(ctx, 'leaf', 0, 0, s * 0.62, pale);
      ctx.restore();
      ctx.strokeStyle = pal.main;
      ctx.lineWidth = s * 0.12;
      ctx.beginPath();
      ctx.moveTo(-s * 0.75, s * 0.95);
      ctx.quadraticCurveTo(0, s * 0.72, s * 0.75, s * 0.95);
      ctx.stroke();
      break;
    }
    case 'bear': {
      ctx.fillStyle = bright;
      circle(ctx, -s * 0.55, -s * 0.62, s * 0.3); ctx.fill();
      circle(ctx, s * 0.55, -s * 0.62, s * 0.3); ctx.fill();
      circle(ctx, 0, -s * 0.05, s * 0.82); ctx.fill();
      ctx.fillStyle = pale;
      circle(ctx, -s * 0.55, -s * 0.62, s * 0.15); ctx.fill();
      circle(ctx, s * 0.55, -s * 0.62, s * 0.15); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, s * 0.32, s * 0.42, s * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14280f';
      circle(ctx, -s * 0.3, -s * 0.22, s * 0.09); ctx.fill();
      circle(ctx, s * 0.3, -s * 0.22, s * 0.09); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, s * 0.18, s * 0.16, s * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(s * 0.72, -s * 0.85);
      ctx.rotate(0.8);
      drawSuitIcon(ctx, 'leaf', 0, 0, s * 0.3, pale);
      ctx.restore();
      break;
    }
    case 'keeper': {
      ctx.strokeStyle = bright;
      ctx.lineWidth = s * 0.2;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.95);
      ctx.lineTo(0, -s * 0.1);
      ctx.moveTo(0, s * 0.25);
      ctx.quadraticCurveTo(-s * 0.6, s * 0.05, -s * 0.78, -s * 0.4);
      ctx.moveTo(0, s * 0.05);
      ctx.quadraticCurveTo(s * 0.55, -s * 0.15, s * 0.7, -s * 0.55);
      ctx.stroke();
      ctx.fillStyle = bright;
      circle(ctx, -s * 0.45, -s * 0.55, s * 0.42); ctx.fill();
      circle(ctx, s * 0.42, -s * 0.68, s * 0.46); ctx.fill();
      circle(ctx, 0, -s * 0.42, s * 0.5); ctx.fill();
      ctx.fillStyle = pale;
      circle(ctx, -s * 0.2, -s * 0.6, s * 0.2); ctx.fill();
      drawLantern(ctx, s * 0.72, s * 0.28, s * 0.3, 'rgba(255,190,80,0.35)', '#f5a83c');
      break;
    }
    case 'oak': {
      ctx.fillStyle = pal.main;
      ctx.beginPath();
      ctx.moveTo(-s * 0.22, s * 0.95);
      ctx.quadraticCurveTo(-s * 0.12, s * 0.1, -s * 0.55, -s * 0.35);
      ctx.lineTo(-s * 0.2, -s * 0.3);
      ctx.quadraticCurveTo(0, -s * 0.05, s * 0.2, -s * 0.3);
      ctx.lineTo(s * 0.55, -s * 0.35);
      ctx.quadraticCurveTo(s * 0.12, s * 0.1, s * 0.22, s * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = bright;
      circle(ctx, -s * 0.55, -s * 0.5, s * 0.48); ctx.fill();
      circle(ctx, s * 0.55, -s * 0.5, s * 0.48); ctx.fill();
      circle(ctx, 0, -s * 0.72, s * 0.55); ctx.fill();
      ctx.fillStyle = pale;
      circle(ctx, -s * 0.25, -s * 0.78, s * 0.2); ctx.fill();
      circle(ctx, s * 0.38, -s * 0.42, s * 0.14); ctx.fill();
      break;
    }
    case 'renewal': {
      ctx.fillStyle = bright;
      circle(ctx, 0, -s * 0.25, s * 0.42);
      ctx.fill();
      ctx.strokeStyle = bright;
      ctx.lineWidth = s * 0.11;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * s * 0.55, -s * 0.25 + Math.sin(ang) * s * 0.55);
        ctx.lineTo(Math.cos(ang) * s * 0.78, -s * 0.25 + Math.sin(ang) * s * 0.78);
        ctx.stroke();
      }
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.13;
      ctx.beginPath();
      ctx.moveTo(-s * 0.85, s * 0.72);
      ctx.quadraticCurveTo(0, s * 0.35, s * 0.85, s * 0.72);
      ctx.stroke();
      drawSuitIcon(ctx, 'leaf', 0, s * 0.62, s * 0.3, pale);
      break;
    }
    case 'acolyte': {
      drawLantern(ctx, 0, s * 0.18, s * 0.62, 'rgba(255,200,90,0.4)', '#f2b64a');
      drawSuitIcon(ctx, 'star', 0, -s * 0.82, s * 0.34, pale);
      drawSuitIcon(ctx, 'star', -s * 0.85, -s * 0.35, s * 0.2, bright);
      drawSuitIcon(ctx, 'star', s * 0.85, -s * 0.35, s * 0.2, bright);
      break;
    }
    case 'banner': {
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.13;
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, -s * 0.95);
      ctx.lineTo(-s * 0.55, s * 0.95);
      ctx.stroke();
      ctx.fillStyle = bright;
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, -s * 0.9);
      ctx.quadraticCurveTo(s * 0.25, -s * 1.02, s * 0.92, -s * 0.72);
      ctx.quadraticCurveTo(s * 0.3, -s * 0.38, s * 0.92, -s * 0.08);
      ctx.quadraticCurveTo(s * 0.2, -s * 0.18, -s * 0.55, -s * 0.02);
      ctx.closePath();
      ctx.fill();
      drawSuitIcon(ctx, 'star', s * 0.18, -s * 0.48, s * 0.3, pale);
      drawSuitIcon(ctx, 'star', -s * 0.55, -s * 1.02, s * 0.2, pale);
      break;
    }
    case 'comet': {
      drawSuitIcon(ctx, 'star', s * 0.55, -s * 0.5, s * 0.55, pale);
      ctx.strokeStyle = bright;
      for (let i = 0; i < 3; i++) {
        ctx.lineWidth = s * (0.16 - i * 0.04);
        ctx.beginPath();
        ctx.moveTo(s * 0.35, -s * 0.35 + i * s * 0.22);
        ctx.quadraticCurveTo(-s * 0.3, s * 0.05 + i * s * 0.22, -s * 1.0, s * 0.55 + i * s * 0.18);
        ctx.stroke();
      }
      break;
    }
    case 'paladin': {
      ctx.fillStyle = bright;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.95);
      ctx.lineTo(s * 0.75, -s * 0.6);
      ctx.quadraticCurveTo(s * 0.75, s * 0.45, 0, s * 0.95);
      ctx.quadraticCurveTo(-s * 0.75, s * 0.45, -s * 0.75, -s * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pale;
      circle(ctx, 0, -s * 0.18, s * 0.3);
      ctx.fill();
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.1;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * s * 0.4, -s * 0.18 + Math.sin(ang) * s * 0.4);
        ctx.lineTo(Math.cos(ang) * s * 0.55, -s * 0.18 + Math.sin(ang) * s * 0.55);
        ctx.stroke();
      }
      ctx.fillStyle = pale;
      rr(ctx, -s * 0.07, s * 0.32, s * 0.14, s * 0.42, s * 0.05);
      ctx.fill();
      break;
    }
    case 'chorus': {
      drawLantern(ctx, -s * 0.62, -s * 0.25, s * 0.42, 'rgba(255,190,80,0.35)', '#f5a83c');
      drawLantern(ctx, s * 0.62, -s * 0.25, s * 0.42, 'rgba(255,150,90,0.35)', '#ef8f4a');
      drawLantern(ctx, 0, s * 0.32, s * 0.52, 'rgba(255,210,110,0.45)', '#f7c65c');
      ctx.strokeStyle = 'rgba(255,238,194,0.7)';
      ctx.lineWidth = s * 0.05;
      ctx.beginPath();
      ctx.moveTo(-s * 1.05, -s * 0.85);
      ctx.quadraticCurveTo(0, -s * 0.5, s * 1.05, -s * 0.85);
      ctx.stroke();
      break;
    }
    case 'starfall': {
      drawSuitIcon(ctx, 'star', -s * 0.15, -s * 0.45, s * 0.62, pale);
      ctx.strokeStyle = bright;
      ctx.lineWidth = s * 0.14;
      for (const [dx, len] of [[-0.55, 0.75], [-0.1, 1.0], [0.38, 0.7]]) {
        ctx.beginPath();
        ctx.moveTo(dx * s, -s * 0.1);
        ctx.lineTo((dx - 0.28) * s, (len - 0.1) * s);
        ctx.stroke();
      }
      ctx.strokeStyle = pale;
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(-s * 0.9, s * 0.88);
      ctx.quadraticCurveTo(0, s * 0.62, s * 0.9, s * 0.88);
      ctx.stroke();
      break;
    }
    default: {
      drawSuitIcon(ctx, suit, 0, 0, s * 0.8, bright);
    }
  }
  ctx.restore();
}

// --- card faces -----------------------------------------------------------------

// Draw one card centred at (cx, cy). `card` is pool data; opts may override
// atk/hp (board minions), dim unplayable cards, glow playable/ready ones,
// and mark frozen / guard / swift / sleeping states.
export function drawCardFace(ctx, cx, cy, w, h, card, opts = {}) {
  const pal = SUITS[card.suit];
  const x = cx - w / 2;
  const y = cy - h / 2;
  const atk = opts.atk ?? card.atk;
  const hp = opts.hp ?? card.hp;
  ctx.save();
  if (opts.rot) {
    ctx.translate(cx, cy);
    ctx.rotate(opts.rot);
    ctx.translate(-cx, -cy);
  }
  if (opts.glow) {
    ctx.save();
    ctx.shadowColor = opts.glow;
    ctx.shadowBlur = 22;
    rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(255,220,130,0.25)';
    ctx.fill();
    ctx.restore();
  }
  shadowed(ctx, () => {
    rr(ctx, x, y, w, h, 12);
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, pal.main);
    grad.addColorStop(1, pal.deep);
    ctx.fillStyle = grad;
    ctx.fill();
  }, 12, 5);
  // Gold trim, double-ruled.
  rr(ctx, x + 2.5, y + 2.5, w - 5, h - 5, 10);
  ctx.strokeStyle = opts.selected ? '#ffe9a3' : 'rgba(232,185,60,0.85)';
  ctx.lineWidth = opts.selected ? 3.5 : 2;
  ctx.stroke();
  rr(ctx, x + 7, y + 7, w - 14, h - 14, 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Art window.
  const artX = x + 10;
  const artY = y + 30;
  const artW = w - 20;
  const artH = h * 0.37;
  rr(ctx, artX, artY, artW, artH, 7);
  const artGrad = ctx.createRadialGradient(cx, artY + artH * 0.45, 6, cx, artY + artH * 0.5, artW * 0.75);
  artGrad.addColorStop(0, pal.main);
  artGrad.addColorStop(1, '#101426');
  ctx.fillStyle = artGrad;
  ctx.fill();
  ctx.save();
  rr(ctx, artX, artY, artW, artH, 7);
  ctx.clip();
  // Faint rays behind the motif.
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 7;
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(cx, artY + artH / 2);
    ctx.lineTo(cx + Math.cos(ang) * artW, artY + artH / 2 + Math.sin(ang) * artW);
    ctx.stroke();
  }
  drawMotif(ctx, card.motif, card.suit, cx, artY + artH / 2, Math.min(artW, artH) * 0.36);
  ctx.restore();
  rr(ctx, artX, artY, artW, artH, 7);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Name banner across the top.
  let nameSize = w >= 140 ? 16.5 : 14.5;
  ctx.font = `bold ${nameSize}px ${SERIF}`;
  while (ctx.measureText(card.name).width > w - 62 && nameSize > 10.5) {
    nameSize -= 0.5;
    ctx.font = `bold ${nameSize}px ${SERIF}`;
  }
  text(ctx, card.name, cx + 8, y + 17, `bold ${nameSize}px ${SERIF}`, pal.ink);

  // Cost gem, top-left: a lantern-flame disc.
  const gemR = w >= 140 ? 16 : 14;
  shadowed(ctx, () => {
    circle(ctx, x + 15, y + 15, gemR);
    const gem = ctx.createRadialGradient(x + 10, y + 9, 2, x + 15, y + 15, gemR + 2);
    gem.addColorStop(0, '#ffe9a3');
    gem.addColorStop(0.6, '#e8a93c');
    gem.addColorStop(1, '#9a6208');
    ctx.fillStyle = gem;
    ctx.fill();
  }, 6, 2);
  circle(ctx, x + 15, y + 15, gemR);
  ctx.strokeStyle = '#5a3a08';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, String(card.cost), x + 15, y + 16, `bold ${gemR + 4}px ${SANS}`, '#3a2404');

  // Suit icon, top-right.
  drawSuitIcon(ctx, card.suit, x + w - 16, y + 16, 9, pal.pale);

  // Rules text box (hand cards and previews; board minions show keywords).
  const boxY = artY + artH + 7;
  const boxH = y + h - 26 - boxY;
  rr(ctx, x + 9, boxY, w - 18, boxH, 7);
  ctx.fillStyle = 'rgba(16,18,32,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (opts.board) {
    const keywords = [];
    if (card.guard) keywords.push('GUARD');
    if (card.swift) keywords.push('SWIFT');
    if (opts.frozen) keywords.push('FROZEN');
    if (keywords.length > 0) {
      text(ctx, keywords.join(' · '), cx, boxY + 15, `bold 12.5px ${SANS}`, pal.pale);
    }
    const suitLine = `${pal.name} ${card.kind === 'spell' ? 'Spell' : 'Minion'}`;
    text(ctx, suitLine, cx, boxY + boxH - 14, `italic 12px ${SERIF}`, 'rgba(255,255,255,0.65)');
  } else {
    const fontSize = w >= 140 ? 12.5 : 11.5;
    ctx.font = `${fontSize}px ${SANS}`;
    const lines = wrapText(ctx, card.text, w - 30).slice(0, 3);
    lines.forEach((line, i) => {
      text(ctx, line, cx, boxY + 13 + i * (fontSize + 3), `${fontSize}px ${SANS}`, '#f4ecd8');
    });
    if (lines.length <= 2) {
      const suitLine = `${pal.name} ${card.kind === 'spell' ? 'Spell' : 'Minion'}`;
      text(ctx, suitLine, cx, boxY + boxH - 10, `italic 11px ${SERIF}`, 'rgba(255,255,255,0.55)');
    }
  }

  // Attack / health badges for minions.
  if (card.kind === 'minion' && atk !== undefined) {
    const badgeR = w >= 140 ? 17 : 15;
    // Attack: amber diamond.
    ctx.save();
    ctx.translate(x + 16, y + h - 15);
    ctx.rotate(Math.PI / 4);
    shadowed(ctx, () => {
      rr(ctx, -badgeR * 0.78, -badgeR * 0.78, badgeR * 1.56, badgeR * 1.56, 5);
      const g = ctx.createLinearGradient(0, -badgeR, 0, badgeR);
      g.addColorStop(0, '#f5c04a');
      g.addColorStop(1, '#b06f08');
      ctx.fillStyle = g;
      ctx.fill();
    }, 6, 2);
    ctx.restore();
    text(ctx, String(atk), x + 16, y + h - 14, `bold ${badgeR + 3}px ${SANS}`, '#33200a');
    // Health: crimson drop, green-tinted when buffed, red when wounded.
    const hpColor = opts.hpState === 'buffed' ? '#57b95e' : opts.hpState === 'wounded' ? '#e0483c' : '#c22f2f';
    shadowed(ctx, () => {
      circle(ctx, x + w - 16, y + h - 15, badgeR);
      const g = ctx.createRadialGradient(x + w - 21, y + h - 21, 2, x + w - 16, y + h - 15, badgeR + 2);
      g.addColorStop(0, '#ffb3a0');
      g.addColorStop(0.45, hpColor);
      g.addColorStop(1, '#6e1414');
      ctx.fillStyle = g;
      ctx.fill();
    }, 6, 2);
    text(ctx, String(hp), x + w - 16, y + h - 14, `bold ${badgeR + 3}px ${SANS}`, '#ffffff');
  } else if (card.kind === 'spell') {
    drawSuitIcon(ctx, card.suit, cx, y + h - 15, 10, pal.pale);
  }

  // State overlays.
  if (opts.frozen) {
    rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(140,210,245,0.34)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,245,255,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, '❄', cx, cy - h * 0.18, `${Math.round(w * 0.3)}px ${SANS}`, 'rgba(240,252,255,0.95)');
  }
  if (opts.sleeping) {
    text(ctx, 'Z z', x + w - 26, y + 40, `bold italic 15px ${SERIF}`, 'rgba(255,255,255,0.85)');
  }
  if (opts.dim) {
    rr(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(8,10,20,0.52)';
    ctx.fill();
  }
  ctx.restore();
}

// Card back: deep indigo with a gold lantern emblem and suit pips.
export function drawCardBack(ctx, cx, cy, w, h, rot = 0) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx.save();
  if (rot) {
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.translate(-cx, -cy);
  }
  shadowed(ctx, () => {
    rr(ctx, x, y, w, h, 9);
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#2c3565');
    g.addColorStop(0.55, '#1a2048');
    g.addColorStop(1, '#10142e');
    ctx.fillStyle = g;
    ctx.fill();
  }, 10, 4);
  rr(ctx, x + 3, y + 3, w - 6, h - 6, 7);
  ctx.strokeStyle = 'rgba(232,185,60,0.8)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  rr(ctx, x + 8, y + 8, w - 16, h - 16, 5);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (w >= 56) {
    drawLantern(ctx, cx, cy, h * 0.2, 'rgba(255,190,80,0.35)', '#f5a83c');
    const suits = ['ember', 'tide', 'leaf', 'star'];
    suits.forEach((suit, i) => {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      drawSuitIcon(ctx, suit, cx + Math.cos(ang) * w * 0.33, cy + Math.sin(ang) * h * 0.36, 7, SUITS[suit].bright);
    });
  } else {
    drawSuitIcon(ctx, 'star', cx, cy, w * 0.24, '#e8b93c');
  }
  ctx.restore();
}

// --- table, heroes, chrome -------------------------------------------------------

function drawTable(ctx, time) {
  const bg = ctx.createRadialGradient(640, 350, 120, 640, 360, 860);
  bg.addColorStop(0, '#274b4a');
  bg.addColorStop(0.55, '#17323a');
  bg.addColorStop(1, '#0a1626');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Felt speckle, deterministic pseudo-random from a fixed lattice.
  ctx.fillStyle = 'rgba(255,255,255,0.028)';
  for (let i = 0; i < 260; i++) {
    const px = ((i * 373) % 1240) + 20;
    const py = ((i * 197) % 680) + 20;
    ctx.fillRect(px, py, 2, 2);
  }
  // Wooden rim with gold pinstripe.
  ctx.strokeStyle = '#4a2c14';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, W - 22, H - 22);
  ctx.strokeStyle = 'rgba(232,185,60,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(34, 34, W - 68, H - 68);
  // Corner lanterns.
  const flick = Math.sin(time * 2.3) * 0.5 + Math.sin(time * 5.1) * 0.3;
  drawLantern(ctx, 52, 52, 17, 'rgba(255,180,80,0.4)', '#f0762e', flick);
  drawLantern(ctx, W - 52, 52, 17, 'rgba(120,200,240,0.35)', '#3fa7d6', -flick);
  drawLantern(ctx, 52, H - 52, 17, 'rgba(150,230,140,0.32)', '#74c365', flick);
  drawLantern(ctx, W - 52, H - 52, 17, 'rgba(255,210,110,0.4)', '#e8b93c', -flick);
  // Board slot guides.
  for (const side of ['enemy', 'player']) {
    for (let i = 0; i < BOARD_MAX; i++) {
      const r = boardCardRect(side, i);
      rr(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.strokeStyle = 'rgba(255,255,255,0.13)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(0,0,0,0.13)';
      ctx.fill();
    }
  }
  // Centre divider flourish.
  ctx.strokeStyle = 'rgba(232,185,60,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(250, 330);
  ctx.lineTo(560, 330);
  ctx.moveTo(720, 330);
  ctx.lineTo(1030, 330);
  ctx.stroke();
  drawSuitIcon(ctx, 'star', 640, 330, 8, 'rgba(232,185,60,0.7)');
}

function drawHero(ctx, side, hero, ui, time) {
  const c = side === 'player' ? LAYOUT.playerHero : LAYOUT.enemyHero;
  const isPlayer = side === 'player';
  const active = ui.state.active === side && !ui.state.over;
  // Portrait disc.
  if (active) {
    ctx.save();
    ctx.shadowColor = 'rgba(255,205,90,0.9)';
    ctx.shadowBlur = 26;
    circle(ctx, c.x, c.y, c.r + 3);
    ctx.fillStyle = 'rgba(255,205,90,0.2)';
    ctx.fill();
    ctx.restore();
  }
  shadowed(ctx, () => {
    circle(ctx, c.x, c.y, c.r);
    const g = ctx.createRadialGradient(c.x - 16, c.y - 20, 8, c.x, c.y, c.r + 6);
    if (isPlayer) {
      g.addColorStop(0, '#8a5a2b');
      g.addColorStop(0.6, '#5a3a1a');
      g.addColorStop(1, '#2e1c0a');
    } else {
      g.addColorStop(0, '#3d4a7a');
      g.addColorStop(0.6, '#26305c');
      g.addColorStop(1, '#131a38');
    }
    ctx.fillStyle = g;
    ctx.fill();
  }, 14, 6);
  circle(ctx, c.x, c.y, c.r);
  ctx.strokeStyle = active ? '#ffd76a' : 'rgba(232,185,60,0.75)';
  ctx.lineWidth = active ? 3.5 : 2.5;
  ctx.stroke();
  circle(ctx, c.x, c.y, c.r - 7);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Keeper silhouette: hooded head over shoulders, lantern in hand.
  ctx.fillStyle = isPlayer ? '#f2d8ae' : '#c9d4f5';
  circle(ctx, c.x, c.y - 14, 17);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + 34, 30, 22, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = isPlayer ? '#7a4a1e' : '#2c3565';
  ctx.beginPath();
  ctx.arc(c.x, c.y - 16, 20, Math.PI * 1.05, Math.PI * 1.95);
  ctx.quadraticCurveTo(c.x, c.y - 44, c.x - 20, c.y - 16);
  ctx.fill();
  const flick = Math.sin(time * 3 + (isPlayer ? 0 : 2)) * 0.4;
  drawLantern(ctx, c.x + 34, c.y + 18, 13, 'rgba(255,190,80,0.45)', isPlayer ? '#f5a83c' : '#7ec8e8', flick);
  // Name plate.
  const nameY = isPlayer ? c.y - c.r - 20 : c.y + c.r + 20;
  text(ctx, isPlayer ? 'You · Lantern Keeper' : 'Rival Keeper', c.x, nameY,
    `bold 15px ${SERIF}`, '#f4ecd8');
  // Health badge.
  const hpX = c.x + c.r - 8;
  const hpY = c.y + c.r - 10;
  shadowed(ctx, () => {
    circle(ctx, hpX, hpY, 21);
    const g = ctx.createRadialGradient(hpX - 6, hpY - 7, 3, hpX, hpY, 24);
    g.addColorStop(0, '#ff9d8a');
    g.addColorStop(0.5, '#c22f2f');
    g.addColorStop(1, '#6e1414');
    ctx.fillStyle = g;
    ctx.fill();
  }, 8, 3);
  circle(ctx, hpX, hpY, 21);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, String(Math.max(0, hero.hp)), hpX, hpY + 1, `bold 21px ${SANS}`, '#ffffff');
  // Shield badge.
  if (hero.shield > 0) {
    const sx = c.x - c.r + 8;
    const sy = c.y - c.r + 12;
    shadowed(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(sx, sy - 18);
      ctx.lineTo(sx + 15, sy - 11);
      ctx.quadraticCurveTo(sx + 15, sy + 10, sx, sy + 19);
      ctx.quadraticCurveTo(sx - 15, sy + 10, sx - 15, sy - 11);
      ctx.closePath();
      const g = ctx.createLinearGradient(sx, sy - 18, sx, sy + 19);
      g.addColorStop(0, '#bfe6f7');
      g.addColorStop(1, '#2e7fb8');
      ctx.fillStyle = g;
      ctx.fill();
    }, 7, 3);
    text(ctx, String(hero.shield), sx, sy + 1, `bold 16px ${SANS}`, '#0d2c42');
  }
  // Energy lanterns: lit pips for available, dim for spent capacity.
  const pipY = isPlayer ? c.y + c.r + 28 : c.y + c.r + 44;
  const pipCx = isPlayer ? c.x + 16 : c.x;
  const pipSpan = 6 * 21;
  for (let i = 0; i < 6; i++) {
    const px = pipCx - pipSpan / 2 + 10 + i * 21;
    const lit = i < hero.energy;
    const inCapacity = i < hero.maxEnergy;
    if (lit) drawLantern(ctx, px, pipY, 8, 'rgba(255,200,90,0.5)', '#f5a83c', flick);
    else {
      circle(ctx, px, pipY, 6);
      ctx.fillStyle = inCapacity ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  text(ctx, `${hero.energy}/${hero.maxEnergy}`, pipCx + pipSpan / 2 + 24, pipY,
    `bold 14px ${SANS}`, '#ffd76a', 'left');
  // Target highlight when the player has an attacker selected.
  if (ui.targetHero === side) {
    circle(ctx, c.x, c.y, c.r + 9 + Math.sin(time * 6) * 2);
    ctx.strokeStyle = 'rgba(255,90,70,0.95)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
}

function drawDeck(ctx, side, hero) {
  const d = side === 'player' ? LAYOUT.playerDeck : LAYOUT.enemyDeck;
  // Stacked backs for depth.
  drawCardBack(ctx, d.x + 5, d.y + 5, d.w, d.h);
  drawCardBack(ctx, d.x, d.y, d.w, d.h);
  const labelY = side === 'player' ? d.y - d.h / 2 - 18 : d.y + d.h / 2 + 18;
  text(ctx, `Deck · ${hero.deck.length}`, d.x, labelY, `bold 14px ${SANS}`, '#e8dfc8');
  if (hero.fatigue > 0) {
    text(ctx, `Fatigue ${hero.fatigue}`, d.x, labelY + (side === 'player' ? -20 : 20),
      `bold 12px ${SANS}`, '#ff9d8a');
  }
}

function drawButton(ctx, r, label, opts = {}) {
  const { enabled = true, hover = false, primary = true } = opts;
  shadowed(ctx, () => {
    rr(ctx, r.x, r.y, r.w, r.h, 14);
    const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    if (!enabled) {
      g.addColorStop(0, '#3a3f52');
      g.addColorStop(1, '#23273a');
    } else if (primary) {
      g.addColorStop(0, hover ? '#f7c65c' : '#e8a93c');
      g.addColorStop(1, hover ? '#d98a1e' : '#b06f08');
    } else {
      g.addColorStop(0, hover ? '#46507e' : '#333d68');
      g.addColorStop(1, '#1d2447');
    }
    ctx.fillStyle = g;
    ctx.fill();
  }, 12, 5);
  rr(ctx, r.x, r.y, r.w, r.h, 14);
  ctx.strokeStyle = enabled ? 'rgba(255,240,200,0.8)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1,
    `bold ${opts.fontSize || 21}px ${SERIF}`,
    enabled ? (primary ? '#33200a' : '#f4ecd8') : 'rgba(255,255,255,0.45)');
}

function drawMute(ctx, muted, hover) {
  const m = LAYOUT.mute;
  circle(ctx, m.x, m.y, m.r);
  ctx.fillStyle = hover ? 'rgba(70,80,126,0.95)' : 'rgba(29,36,71,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,185,60,0.7)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, muted ? '✕' : '♪', m.x, m.y + 1, `bold 19px ${SANS}`, muted ? '#ff9d8a' : '#ffd76a');
}

// --- battle screen ---------------------------------------------------------------

export function drawBattle(ctx, ui, time) {
  const state = ui.state;
  ctx.save();
  if (ui.shake.t > 0) {
    const mag = ui.shake.mag * Math.min(1, ui.shake.t * 4);
    ctx.translate(Math.sin(time * 90) * mag, Math.cos(time * 77) * mag * 0.7);
  }
  drawTable(ctx, time);

  // Enemy hand as fanned backs with a count.
  const enemyHand = state.enemy.hand;
  enemyHand.forEach((_, i) => {
    const pose = enemyHandPose(i, enemyHand.length);
    drawCardBack(ctx, pose.x, pose.y, 52, 72, pose.rot);
  });
  if (enemyHand.length > 0) {
    text(ctx, `Rival hand · ${enemyHand.length}`, 640, 108, `bold 13px ${SANS}`, 'rgba(232,223,200,0.85)');
  }

  drawHero(ctx, 'enemy', state.enemy, ui, time);
  drawHero(ctx, 'player', state.player, ui, time);
  drawDeck(ctx, 'enemy', state.enemy);
  drawDeck(ctx, 'player', state.player);

  // Boards.
  for (const side of ['enemy', 'player']) {
    state[side].board.forEach((minion, i) => {
      const r = boardCardRect(side, i);
      const card = CARD_BY_ID[minion.cardId] || {
        id: minion.cardId, name: minion.name, suit: minion.suit, kind: 'minion',
        cost: 1, atk: minion.atk, hp: minion.maxHp, motif: minion.motif,
        guard: minion.guard, swift: minion.swift, text: '',
      };
      const ready = side === 'player' && state.active === 'player' && minionReady(minion) && !ui.aiBusy;
      const isTarget = ui.targetUids && ui.targetUids.has(minion.uid);
      const lunge = ui.lunges[minion.uid];
      let cx = r.x + r.w / 2;
      let cy = r.y + r.h / 2;
      if (lunge) {
        cx += lunge.dx * lunge.k;
        cy += lunge.dy * lunge.k;
      }
      const shakeX = ui.cardShake[minion.uid] > 0 ? Math.sin(time * 80) * 4 : 0;
      drawCardFace(ctx, cx + shakeX, cy, r.w, r.h, card, {
        board: true,
        atk: minion.atk,
        hp: minion.hp,
        hpState: minion.hp < minion.maxHp ? 'wounded' : minion.maxHp > card.hp ? 'buffed' : 'normal',
        frozen: minion.frozen,
        sleeping: minion.justPlayed && !minion.swift,
        selected: ui.selectedUid === minion.uid,
        glow: isTarget ? 'rgba(255,90,70,0.95)' : ready ? 'rgba(120,255,150,0.75)' : null,
        dim: side === 'player' && state.active === 'player' && !ready && !minion.frozen && minion.attacked,
      });
      if (ready && ui.selectedUid !== minion.uid) {
        rr(ctx, cx - 30, r.y - 9, 60, 18, 9);
        ctx.fillStyle = 'rgba(18,64,32,0.95)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(159,232,168,0.9)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        text(ctx, 'READY', cx, r.y + 1, `bold 11px ${SANS}`, '#c8f5d2');
      }
    });
  }

  // Log line: the latest event, centred on the divider.
  const lastLog = state.log[state.log.length - 1] || '';
  rr(ctx, 330, 316, 620, 28, 14);
  ctx.fillStyle = 'rgba(8,12,24,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,185,60,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.font = `14px ${SANS}`;
  let shown = lastLog;
  while (ctx.measureText(shown).width > 596 && shown.length > 8) shown = shown.slice(0, -2);
  if (shown !== lastLog) shown = `${shown.trim()}…`;
  text(ctx, shown, 640, 331, `14px ${SANS}`, '#efe6cf');

  // Turn indicator + End Turn.
  text(ctx, `Turn ${state.turn}`, LAYOUT.endTurn.x + LAYOUT.endTurn.w / 2, LAYOUT.endTurn.y - 34,
    `bold 17px ${SERIF}`, '#f4ecd8');
  const yourTurn = state.active === 'player' && !state.over && !ui.aiBusy;
  text(ctx, state.over ? 'Duel over' : yourTurn ? 'Your move' : 'Rival is thinking…',
    LAYOUT.endTurn.x + LAYOUT.endTurn.w / 2, LAYOUT.endTurn.y - 13,
    `13px ${SANS}`, yourTurn ? '#9fe8a8' : 'rgba(232,223,200,0.75)');
  drawButton(ctx, LAYOUT.endTurn, 'End Turn', {
    enabled: yourTurn,
    hover: ui.hover === 'endTurn',
  });
  text(ctx, 'E / Enter', LAYOUT.endTurn.x + LAYOUT.endTurn.w / 2, LAYOUT.endTurn.y + LAYOUT.endTurn.h + 16,
    `12px ${SANS}`, 'rgba(232,223,200,0.6)');

  // Player hand, fanned; hovered card last so it sits on top.
  const hand = state.player.hand;
  const order = hand.map((_, i) => i).sort((a, b) =>
    (a === ui.hoverHand ? 1 : 0) - (b === ui.hoverHand ? 1 : 0));
  for (const i of order) {
    const card = CARD_BY_ID[hand[i]];
    const raised = i === ui.hoverHand;
    const pose = handCardPose(i, hand.length, raised);
    const shakeX = ui.handShake[i] > 0 ? Math.sin(time * 80 + i) * 5 : 0;
    const affordable = card.cost <= state.player.energy && yourTurn &&
      (card.kind === 'spell' || state.player.board.length < BOARD_MAX);
    drawCardFace(ctx, pose.x + shakeX, pose.y, LAYOUT.handCard.w * pose.scale, LAYOUT.handCard.h * pose.scale, card, {
      rot: pose.rot,
      glow: affordable ? 'rgba(255,215,106,0.8)' : null,
      dim: !affordable && yourTurn,
      selected: raised,
    });
    // Hotkey number pill at the card's bottom edge.
    const keyY = pose.y + (LAYOUT.handCard.h * pose.scale) / 2 - 4;
    circle(ctx, pose.x, keyY, 10);
    ctx.fillStyle = 'rgba(10,14,34,0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,185,60,0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, String(i + 1), pose.x, keyY + 1, `bold 12px ${SANS}`, '#ffe9a3');
  }
  if (hand.length === 0 && !state.over) {
    text(ctx, 'Your hand is empty — End Turn to draw.', 640, 640, `italic 17px ${SERIF}`, 'rgba(244,236,216,0.8)');
  }

  // Tooltip for the hovered hand card: full text, large and legible.
  if (ui.hoverHand >= 0 && hand[ui.hoverHand]) {
    const card = CARD_BY_ID[hand[ui.hoverHand]];
    const pose = handCardPose(ui.hoverHand, hand.length, true);
    const tw = 300;
    const tx = Math.max(40, Math.min(W - tw - 40, pose.x - tw / 2));
    const ty = 388;
    shadowed(ctx, () => {
      rr(ctx, tx, ty, tw, 92, 12);
      ctx.fillStyle = 'rgba(12,16,34,0.94)';
      ctx.fill();
    }, 16, 6);
    rr(ctx, tx, ty, tw, 92, 12);
    ctx.strokeStyle = SUITS[card.suit].bright;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawSuitIcon(ctx, card.suit, tx + 24, ty + 24, 11, SUITS[card.suit].bright);
    text(ctx, `${card.name} · ${card.cost} energy`, tx + 44, ty + 24,
      `bold 17px ${SERIF}`, '#f4ecd8', 'left');
    ctx.font = `14.5px ${SANS}`;
    wrapText(ctx, card.text, tw - 36).slice(0, 3).forEach((line, i) => {
      text(ctx, line, tx + 18, ty + 52 + i * 19, `14.5px ${SANS}`, '#e8dfc8', 'left');
    });
  }

  // Selection hint.
  if (ui.selectedUid) {
    const minion = state.player.board.find((m) => m.uid === ui.selectedUid);
    if (minion) {
      rr(ctx, 440, 128, 400, 30, 15);
      ctx.fillStyle = 'rgba(90,20,10,0.85)';
      ctx.fill();
      text(ctx, `${minion.name} — click a glowing target to attack`, 640, 144,
        `bold 14.5px ${SANS}`, '#ffe9d8');
    }
  }

  // Transient message (invalid actions and the like).
  if (ui.message.t > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, ui.message.t * 2);
    rr(ctx, 390, 512, 500, 34, 17);
    ctx.fillStyle = 'rgba(70,16,10,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,120,0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, ui.message.text, 640, 530, `bold 15.5px ${SANS}`, '#ffe9d8');
    ctx.restore();
  }

  drawMute(ctx, ui.muted, ui.hover === 'mute');
  text(ctx, `seed ${state.seed}`, 44, 706, `12px ${SANS}`, 'rgba(232,223,200,0.5)', 'left');

  drawFloaters(ctx, ui);
  drawParticles(ctx, ui);
  drawBanner(ctx, ui);
  ctx.restore();
}

function drawFloaters(ctx, ui) {
  for (const f of ui.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, f.t * 1.6));
    ctx.font = `bold ${f.size || 26}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10,8,4,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}

function drawParticles(ctx, ui) {
  for (const p of ui.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.t * 1.8)) * 0.9;
    ctx.fillStyle = p.color;
    circle(ctx, p.x, p.y, p.r);
    ctx.fill();
    ctx.restore();
  }
}

function drawBanner(ctx, ui) {
  if (ui.banner.t <= 0) return;
  const total = ui.banner.total || 1.4;
  const k = 1 - ui.banner.t / total; // 0 → 1 over the banner's life
  const alpha = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
  const scale = 0.92 + Math.min(1, k * 4) * 0.08;
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.translate(640, 330);
  ctx.scale(scale, scale);
  rr(ctx, -270, -42, 540, 84, 16);
  const g = ctx.createLinearGradient(0, -42, 0, 42);
  g.addColorStop(0, 'rgba(38,28,10,0.94)');
  g.addColorStop(1, 'rgba(18,14,6,0.94)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,185,60,0.9)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  drawSuitIcon(ctx, 'star', -228, 0, 13, '#e8b93c');
  drawSuitIcon(ctx, 'star', 228, 0, 13, '#e8b93c');
  text(ctx, ui.banner.text, 0, 2, `bold 38px ${SERIF}`, '#ffe9a3');
  ctx.restore();
}

// --- title & end screens -----------------------------------------------------------

function drawNightSky(ctx, time, ui) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0d1230');
  bg.addColorStop(0.55, '#17224a');
  bg.addColorStop(1, '#0a2e33');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Stars.
  for (let i = 0; i < 130; i++) {
    const px = (i * 467) % W;
    const py = (i * 281) % 430;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.9 + i * 1.7));
    ctx.fillStyle = `rgba(255,244,214,${(0.55 * tw).toFixed(3)})`;
    circle(ctx, px, py, i % 9 === 0 ? 2 : 1.2);
    ctx.fill();
  }
  // Moon.
  const moon = ctx.createRadialGradient(1120, 96, 10, 1120, 96, 90);
  moon.addColorStop(0, 'rgba(255,242,196,0.9)');
  moon.addColorStop(0.35, 'rgba(255,242,196,0.25)');
  moon.addColorStop(1, 'rgba(255,242,196,0)');
  ctx.fillStyle = moon;
  circle(ctx, 1120, 96, 90);
  ctx.fill();
  ctx.fillStyle = '#f7ecc8';
  circle(ctx, 1120, 96, 34);
  ctx.fill();
  ctx.fillStyle = 'rgba(210,190,140,0.5)';
  circle(ctx, 1108, 86, 7); ctx.fill();
  circle(ctx, 1132, 108, 5); ctx.fill();
  // Distant rooftops.
  ctx.fillStyle = '#0a1026';
  ctx.beginPath();
  ctx.moveTo(0, 640);
  const roofs = [90, 60, 120, 70, 140, 55, 110, 80, 130, 65, 100, 75, 120, 60];
  let rx = 0;
  for (const rw of roofs) {
    ctx.lineTo(rx, 640 - (rw % 50));
    ctx.lineTo(rx + rw / 2, 600 - (rw % 40));
    ctx.lineTo(rx + rw, 640 - (rw % 50));
    rx += rw;
  }
  ctx.lineTo(W, 640);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  // Strings of festival lanterns.
  const strings = [
    { y: 66, sag: 54, colors: ['#f0762e', '#e8b93c', '#3fa7d6', '#74c365'] },
    { y: 128, sag: 66, colors: ['#3fa7d6', '#f0762e', '#74c365', '#e8b93c'] },
  ];
  for (const str of strings) {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-20, str.y);
    ctx.quadraticCurveTo(640, str.y + str.sag * 2, W + 20, str.y);
    ctx.stroke();
    for (let i = 0; i < 11; i++) {
      const t = (i + 0.5) / 11;
      const px = -20 + t * (W + 40);
      const py = (1 - t) * (1 - t) * str.y + 2 * (1 - t) * t * (str.y + str.sag * 2) + t * t * str.y;
      const sway = Math.sin(time * 1.4 + i * 1.3) * 3;
      drawLantern(ctx, px + sway, py + 20, 15, 'rgba(255,190,80,0.32)',
        str.colors[i % str.colors.length], Math.sin(time * 2.6 + i) * 0.4);
    }
  }
  // Rising embers.
  for (const p of ui.embers) {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    circle(ctx, p.x, p.y, p.r);
    ctx.fill();
    ctx.restore();
  }
}

export function drawTitle(ctx, ui, time) {
  drawNightSky(ctx, time, ui);
  // Decorative fanned cards along the bottom.
  const fanIds = ['phoenix-herald', 'wave-rider', 'elder-oak', 'comet-rider', 'frost-sage'];
  fanIds.forEach((id, i) => {
    const mid = (fanIds.length - 1) / 2;
    const cx = 640 + (i - mid) * 138;
    const cy = 700 + Math.abs(i - mid) * 16;
    drawCardFace(ctx, cx, cy, 132, 184, CARD_BY_ID[id], { rot: (i - mid) * 0.09 });
  });
  // Title block.
  ctx.save();
  ctx.shadowColor = 'rgba(255,170,60,0.55)';
  ctx.shadowBlur = 34;
  text(ctx, 'EMBER & TIDE', 640, 238, `bold 84px ${SERIF}`, '#ffe9a3');
  ctx.restore();
  text(ctx, 'L A N T E R N   D U E L', 640, 296, `bold 30px ${SERIF}`, '#bfe6f7');
  drawSuitIcon(ctx, 'ember', 318, 296, 13, SUITS.ember.bright);
  drawSuitIcon(ctx, 'tide', 962, 296, 13, SUITS.tide.bright);
  text(ctx, 'A two-hero card battler beneath the festival lanterns', 640, 334,
    `italic 19px ${SERIF}`, 'rgba(244,236,216,0.92)');

  // How-to-play panel.
  const px = 330;
  const py = 356;
  const pw = 620;
  const ph = 100;
  shadowed(ctx, () => {
    rr(ctx, px, py, pw, ph, 14);
    ctx.fillStyle = 'rgba(10,14,34,0.82)';
    ctx.fill();
  }, 18, 6);
  rr(ctx, px, py, pw, ph, 14);
  ctx.strokeStyle = 'rgba(232,185,60,0.55)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const lines = [
    'Spend lantern energy to play cards — glowing cards are playable.',
    'Click a READY minion, then a glowing target, to attack. Guard must be hit first.',
    'Reduce the rival keeper from 30 Health to 0. Keys: 1–7 play · E end turn · M mute.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 640, py + 26 + i * 27, `16.5px ${SANS}`, '#efe6cf');
  });

  drawButton(ctx, LAYOUT.start, 'Start Duel', { hover: ui.hover === 'start', fontSize: 27 });
  drawMute(ctx, ui.muted, ui.hover === 'mute');
  text(ctx, `seed ${ui.state.seed} · add ?seed=N for a different duel`, 640, 560,
    `13px ${SANS}`, 'rgba(232,223,200,0.65)');
}

export function drawEnd(ctx, ui, time) {
  const state = ui.state;
  const won = state.over === 'win';
  // The finished table, dimmed, behind the verdict panel.
  drawBattle(ctx, { ...ui, hoverHand: -1, selectedUid: null, banner: { t: 0 } }, time);
  ctx.fillStyle = won ? 'rgba(20,26,8,0.55)' : 'rgba(8,8,22,0.68)';
  ctx.fillRect(0, 0, W, H);
  drawNightSkyOverlayLanterns(ctx, time, won);

  const px = 340;
  const py = 130;
  const pw = 600;
  const ph = 452;
  shadowed(ctx, () => {
    rr(ctx, px, py, pw, ph, 20);
    const g = ctx.createLinearGradient(px, py, px, py + ph);
    g.addColorStop(0, won ? '#2c2410' : '#141a38');
    g.addColorStop(1, won ? '#171106' : '#0a0e24');
    ctx.fillStyle = g;
    ctx.fill();
  }, 30, 10);
  rr(ctx, px, py, pw, ph, 20);
  ctx.strokeStyle = won ? '#e8b93c' : 'rgba(150,170,220,0.7)';
  ctx.lineWidth = 3;
  ctx.stroke();
  rr(ctx, px + 10, py + 10, pw - 20, ph - 20, 15);
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  drawLantern(ctx, 640, py + 74, 30,
    won ? 'rgba(255,200,90,0.55)' : 'rgba(140,170,220,0.3)',
    won ? '#f5a83c' : '#54648f', Math.sin(time * 2.4) * 0.4);
  ctx.save();
  ctx.shadowColor = won ? 'rgba(255,190,80,0.6)' : 'rgba(120,150,220,0.5)';
  ctx.shadowBlur = 26;
  text(ctx, won ? 'VICTORY' : 'DEFEAT', 640, py + 152, `bold 64px ${SERIF}`,
    won ? '#ffe9a3' : '#c9d4f5');
  ctx.restore();
  text(ctx, won
    ? 'The rival lantern goes dark. The festival is yours.'
    : 'Your lantern gutters out — but dawn always relights it.',
  640, py + 196, `italic 18px ${SERIF}`, 'rgba(244,236,216,0.92)');

  // Stats grid.
  const stats = [
    ['Turns', String(state.stats.turns)],
    ['Damage dealt', String(state.stats.damageDealt)],
    ['Cards played', String(state.stats.cardsPlayed)],
    ['Minions summoned', String(state.stats.minionsSummoned)],
    ['Your Health', String(Math.max(0, state.player.hp))],
    ['Rival Health', String(Math.max(0, state.enemy.hp))],
  ];
  stats.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const cx = px + 110 + col * 190;
    const cy = py + 252 + row * 72;
    text(ctx, value, cx, cy, `bold 34px ${SANS}`, won ? '#ffd76a' : '#e8dfc8');
    text(ctx, label, cx, cy + 28, `13.5px ${SANS}`, 'rgba(232,223,200,0.75)');
  });

  drawButton(ctx, LAYOUT.again, 'Play Again', { hover: ui.hover === 'again', fontSize: 25 });
  text(ctx, 'Press R to relight the lanterns', 640, LAYOUT.again.y + LAYOUT.again.h + 24,
    `13px ${SANS}`, 'rgba(232,223,200,0.65)');
  drawMute(ctx, ui.muted, ui.hover === 'mute');
}

function drawNightSkyOverlayLanterns(ctx, time, won) {
  const colors = won
    ? ['#f0762e', '#e8b93c', '#74c365', '#3fa7d6']
    : ['#54648f', '#3d4a7a', '#54648f', '#3d4a7a'];
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-20, 40);
  ctx.quadraticCurveTo(640, 150, W + 20, 40);
  ctx.stroke();
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11;
    const px = -20 + t * (W + 40);
    const py = (1 - t) * (1 - t) * 40 + 2 * (1 - t) * t * 150 + t * t * 40;
    drawLantern(ctx, px, py + 18, 14, 'rgba(255,190,80,0.3)',
      colors[i % colors.length], Math.sin(time * 2.6 + i) * 0.4);
  }
}
