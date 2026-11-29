// parts.js — the buildable parts of Moonbridge Yard.
// A "part" is a small bundle of physics particles + sticks plus the drawing
// info the renderer needs. Every part is built by one function here, so the
// toolbar, the presets and the screenshots all build the same way.

import { makeParticle, makeStick, addParticle, addStick } from './physics.js';

// What the toolbar offers, in order. key = keyboard shortcut, cost = the
// parts budget each one spends, blurb = the tooltip line.
export const PART_CATALOG = [
  { id: 'beam',    name: 'Wood Beam',   key: '1', cost: 2,  blurb: 'Light, bendy, snaps under heavy strain' },
  { id: 'steel',   name: 'Steel Beam',  key: '2', cost: 4,  blurb: 'Heavy and strong — holds twice the load' },
  { id: 'block',   name: 'Crate',       key: '3', cost: 3,  blurb: 'A solid box. Stack it, stand on it' },
  { id: 'wheel',   name: 'Wheel',       key: '4', cost: 3,  blurb: 'Rolls freely — the heart of any cart' },
  { id: 'ball',    name: 'Ball',        key: '5', cost: 2,  blurb: 'Bouncy test weight' },
  { id: 'rope',    name: 'Rope',        key: '6', cost: 2,  blurb: 'Sags, swings, holds from above' },
  { id: 'thrust',  name: 'Thruster',    key: '7', cost: 5,  blurb: 'Pushes hard while you hold SPACE' },
  { id: 'orb',     name: 'Payload Orb', key: '8', cost: 0,  blurb: 'The precious cargo — deliver it to the beacon' },
  { id: 'pin',     name: 'Anchor Pin',  key: '9', cost: 1,  blurb: 'Nails a joint to the sky — nothing moves it' },
];

export const BEAM_LEN = 90;
export const BLOCK_SIZE = 56;

// A beam is two end particles joined by one stiff stick. angle in radians.
export function buildBeam(world, x, y, angle, kind) {
  const dx = Math.cos(angle) * BEAM_LEN / 2;
  const dy = Math.sin(angle) * BEAM_LEN / 2;
  const a = addParticle(world, makeParticle(x - dx, y - dy, 9, kind === 'steel' ? 3 : 1.5));
  const b = addParticle(world, makeParticle(x + dx, y + dy, 9, kind === 'steel' ? 3 : 1.5));
  const stick = addStick(world, makeStick(a, b, 1, kind === 'steel' ? 0.12 : 0.07, kind));
  return { type: kind, particles: [a, b], sticks: [stick], angle };
}

// A crate is four corner particles with edge sticks and both diagonals,
// so it keeps its shape until it is truly crushed.
export function buildBlock(world, x, y, angle = 0) {
  const h = BLOCK_SIZE / 2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const corners = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([cx, cy]) => {
    const rx = cx * cos - cy * sin;
    const ry = cx * sin + cy * cos;
    return addParticle(world, makeParticle(x + rx, y + ry, 10, 2));
  });
  const sticks = [];
  const link = (i, j, stiff, brk) => sticks.push(addStick(world, makeStick(corners[i], corners[j], stiff, brk, 'wood')));
  link(0, 1, 1, 0.12); link(1, 2, 1, 0.12); link(2, 3, 1, 0.12); link(3, 0, 1, 0.12);
  link(0, 2, 0.9, 0.15); link(1, 3, 0.9, 0.15);
  return { type: 'block', particles: corners, sticks, angle };
}

// A wheel is one fat particle that rolls. It spins visually by the distance
// it has travelled; the renderer reads part.roll.
export function buildWheel(world, x, y) {
  const p = addParticle(world, makeParticle(x, y, 20, 2.5));
  p.bounce = 0.45;
  return { type: 'wheel', particles: [p], sticks: [], roll: 0, lastX: x };
}

export function buildBall(world, x, y) {
  const p = addParticle(world, makeParticle(x, y, 16, 2));
  p.bounce = 0.6;
  return { type: 'ball', particles: [p], sticks: [] };
}

// A rope is a chain of small particles hanging from its top end. The top
// particle is pinned in place unless the player hangs it from a part.
export function buildRope(world, x, y, segments = 6) {
  const parts = [];
  let prev = addParticle(world, makeParticle(x, y, 5, 0.5, true));
  parts.push(prev);
  const sticks = [];
  for (let i = 1; i <= segments; i++) {
    const p = addParticle(world, makeParticle(x, y + i * 16, 5, 0.5));
    sticks.push(addStick(world, makeStick(prev, p, 1, 0.12, 'rope')));
    parts.push(p);
    prev = p;
  }
  return { type: 'rope', particles: parts, sticks };
}

// A thruster bolts onto the nearest particle and pushes along its aim while
// SPACE is held. It is drawn as a little rocket nozzle.
export function buildThruster(world, x, y, angle = -Math.PI / 2) {
  const p = addParticle(world, makeParticle(x, y, 10, 1.2));
  return { type: 'thrust', particles: [p], sticks: [], angle, thrusting: false, flame: 0 };
}

// The payload orb: one glowing ball. Deliver it to the beacon and the level
// is won. Only one may exist at a time.
export function buildOrb(world, x, y) {
  const p = addParticle(world, makeParticle(x, y, 15, 1.5));
  p.bounce = 0.35;
  return { type: 'orb', particles: [p], sticks: [] };
}

// An anchor pin nails one point of the world to the sky. It is a pinned
// particle other parts can be welded to by placing a beam end near it.
export function buildPin(world, x, y) {
  const p = addParticle(world, makeParticle(x, y, 7, 1, true));
  return { type: 'pin', particles: [p], sticks: [] };
}

// Weld two parts together at their nearest particles (the "join" tool).
// A joint often holds more than two particles — two beam ends meeting plus
// a diagonal's end, all within a few pixels. Welding only the nearest pair
// leaves the third particle free to collide with the other two at 5 px
// apart, which injects energy until the joint explodes. So the weld joins
// each chosen particle to EVERY particle of the other part within reach:
// the joint becomes a clique and nothing at it collides.
export function weldParts(world, partA, partB, maxDist = 46) {
  let best = null;
  let bestD = Infinity;
  for (const a of partA.particles) {
    for (const b of partB.particles) {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < bestD) { bestD = d; best = [a, b]; }
    }
  }
  if (!best || bestD > maxDist) return null;
  const [a0, b0] = best;
  const made = [];
  const weld = (a, b) => {
    if (a === b) return;
    if (world.sticks.some((s) => s.kind === 'weld' && ((s.a === a && s.b === b) || (s.a === b && s.b === a)))) return;
    made.push(addStick(world, makeStick(a, b, 1, Infinity, 'weld')));
  };
  for (const b of partB.particles) {
    if (Math.hypot(a0.x - b.x, a0.y - b.y) <= maxDist) weld(a0, b);
  }
  for (const a of partA.particles) {
    if (Math.hypot(a.x - b0.x, a.y - b0.y) <= maxDist) weld(a, b0);
  }
  return made[0] ?? null;
}

// Remove a part from the world: its sticks break, its particles leave.
export function removePart(world, part) {
  world.sticks = world.sticks.filter((s) => !part.sticks.includes(s) && !part.particles.includes(s.a) && !part.particles.includes(s.b));
  world.particles = world.particles.filter((p) => !part.particles.includes(p));
}

// The centre of a part, for labels, goals and the camera.
export function partCenter(part) {
  let x = 0, y = 0;
  for (const p of part.particles) { x += p.x; y += p.y; }
  return { x: x / part.particles.length, y: y / part.particles.length };
}
