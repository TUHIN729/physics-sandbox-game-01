// levels.js — the three yards of Moonbridge Yard: their ground, their goal
// and the preset builds the screenshots use. A level is just data: where the
// ground runs, where the beacon glows, where the orb starts, and how many
// parts the player may spend.

import { addGround } from './physics.js';
import { buildBeam, buildBlock, buildWheel, buildOrb, buildPin, buildRope, buildThruster, buildBall, weldParts } from './parts.js';

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const GROUND_Y = 760;

export const LEVELS = [
  {
    id: 'chasm',
    name: '1 · Cross the Chasm',
    goal: 'Build a bridge and roll the payload orb into the beacon.',
    budget: 26,
    orbStart: { x: 180, y: 640 },
    beacon: { x: 1330, y: 700, r: 46 },
    hint: 'Beams weld end to end. Pin a beam to the cliff edge first — then span the gap.',
  },
  {
    id: 'beacon',
    name: '2 · Reach the Beacon',
    goal: 'Lift the orb 420 px up to the high beacon. A tower, a ramp, a crane — your call.',
    budget: 30,
    orbStart: { x: 200, y: 640 },
    beacon: { x: 1290, y: 300, r: 46 },
    hint: 'Ropes hang from pins. Thrusters fire while the sim runs.'
  },
  {
    id: 'quake',
    name: '3 · Quake Yard',
    goal: 'Build the tallest tower you can, then survive three quakes. Height after the last quake is your score.',
    budget: 34,
    orbStart: null,
    beacon: null,
    hint: 'Triangles hold. Squares fold. Press Q to call a quake when you are ready.',
  },
];

// Lay the ground for a level: two cliffs with a chasm, or one flat yard.
export function buildTerrain(world, level) {
  if (level.id === 'quake') {
    addGround(world, 0, GROUND_Y, WORLD_W, GROUND_Y);
    // A couple of low hills to make the yard look built, not empty.
    addGround(world, 90, GROUND_Y, 260, GROUND_Y - 40);
    addGround(world, 260, GROUND_Y - 40, 430, GROUND_Y);
    addGround(world, 1180, GROUND_Y, 1330, GROUND_Y - 40);
    addGround(world, 1330, GROUND_Y - 40, 1500, GROUND_Y);
    return;
  }
  // Left cliff and right cliff with the chasm between them.
  addGround(world, 0, GROUND_Y, 620, GROUND_Y);
  addGround(world, 980, GROUND_Y, WORLD_W, GROUND_Y);
  // Chasm walls and floor, far below, so a dropped orb is lost, not saved.
  addGround(world, 620, GROUND_Y, 620, 900);
  addGround(world, 980, GROUND_Y, 980, 900);
  addGround(world, 620, 900, 980, 900);
  if (level.id === 'beacon') {
    // A high ledge on the right cliff holds the beacon.
    addGround(world, 1120, 470, 1460, 470);
    addGround(world, 1120, 470, 1120, GROUND_Y);
    addGround(world, 1460, 470, 1460, GROUND_Y);
  }
}

// --- presets: real builds the game can drop in, used by screenshots --------

function weldChain(world, parts, maxDist = 100) {
  for (let i = 0; i + 1 < parts.length; i++) weldParts(world, parts[i], parts[i + 1], maxDist);
}

// A wooden truss bridge across the chasm, mid-span, with the orb rolling on it.
export function presetBridge(world) {
  const parts = [];
  // Two pinned anchors at the cliff edges.
  const pinL = buildPin(world, 610, GROUND_Y - 10);
  const pinR = buildPin(world, 990, GROUND_Y - 10);
  parts.push(pinL, pinR);
  // Lower chord: beams laid end to end across the gap.
  // The deck is steel: it carries the orb, so it gets the strong beams.
  const chord = [];
  for (let i = 0; i < 4; i++) {
    chord.push(buildBeam(world, 660 + i * 90, GROUND_Y - 12, 0, 'steel'));
  }
  weldChain(world, [pinL, ...chord, pinR]);
  // Upper chord + diagonals: a proper truss, so it holds a rolling orb.
  const top = [];
  for (let i = 0; i < 3; i++) {
    top.push(buildBeam(world, 705 + i * 90, GROUND_Y - 78, 0, 'wood'));
  }
  weldChain(world, top);
  // Real diagonal beams, one per bay, so the truss triangulates and the
  // deck stays flat instead of folding into a V under the orb's weight.
  for (let i = 0; i < 3; i++) {
    const bx = 705 + i * 90; // bottom node
    const tx = 750 + i * 90; // top node
    const diag = buildBeam(world, (bx + tx) / 2, (GROUND_Y - 12 + GROUND_Y - 78) / 2,
      Math.atan2(-66, 45), 'wood');
    parts.push(diag);
    weldParts(world, diag, chord[i], 100);
    weldParts(world, diag, top[i], 100);
  }
  // (No direct welds between chord and top: the diagonals are the triangulation.
  // A direct weld on top of a diagonal beam over-constrains the joint and the
  // solver fights itself until something flies apart.)
  parts.push(...chord, ...top);
  // The orb, rolling across the middle of the bridge.
  const orb = buildOrb(world, 800, GROUND_Y - 60);
  orb.particles[0].px = orb.particles[0].x - 220 * (1 / 60);
  parts.push(orb);
  return { parts, orb };
}

// A wheeled cart with a thruster, mid-flight over the chasm.
export function presetCart(world) {
  const parts = [];
  const deck = buildBeam(world, 800, 560, 0, 'steel');
  const w1 = buildWheel(world, 760, 600);
  const w2 = buildWheel(world, 840, 600);
  const thr = buildThruster(world, 800, 540, -Math.PI / 2.4);
  const orb = buildOrb(world, 800, 520);
  weldParts(world, deck, w1, 100);
  weldParts(world, deck, w2, 100);
  weldParts(world, deck, thr, 100);
  weldParts(world, deck, orb, 100);
  parts.push(deck, w1, w2, thr, orb);
  // Launch it: up and to the right, spinning slightly. Every part gets the
  // same velocity — give it to the deck alone and the wheels lag behind on
  // their welds, which torques the whole cart end over end.
  for (const part of parts) {
    for (const p of part.particles) {
      p.px = p.x - 300 * (1 / 60);
      p.py = p.y + 300 * (1 / 60);
    }
  }
  return { parts, orb, thruster: thr };
}

// A tall tower of crates and beams, already cracking under a quake: the top
// leans, crates tumble. Geometry matters: blocks sit 40 px apart side by
// side and floors 62 px apart, so no two particles spawn overlapping —
// touching corners are welded to the floor below, which is what stops the
// spawn collision from blowing the tower apart on step zero.
export function presetTower(world) {
  const parts = [];
  const base = 800;
  let prevFloor = null;
  for (let floor = 0; floor < 4; floor++) {
    const y = GROUND_Y - 28 - floor * 88;
    const b1 = buildBlock(world, base - 48, y, 0);
    const b2 = buildBlock(world, base + 48, y, 0);
    const beam = buildBeam(world, base, y - 40, 0, 'wood');
    parts.push(b1, b2, beam);
    weldParts(world, b1, b2, 100);
    weldParts(world, b1, beam, 100);
    weldParts(world, b2, beam, 100);
    if (prevFloor) {
      // One tether between the beams only: the floors rest on each other
      // through their blocks, so a quake can shear a floor off its beam
      // instead of the whole tower wobbling as one rigid monolith.
      weldParts(world, prevFloor[2], beam, 100);
    }
    prevFloor = [b1, b2, beam];
  }
  // (Spacing 88, not 62: an upper floor's blocks must clear the beam
  // below them — at 62 their bottom corners spawn 6 px inside that beam's
  // collision band and the contact push fires every step until it explodes.)
  const topBeam = parts[parts.length - 1];
  for (const p of topBeam.particles) { p.px = p.x - 170 * (1 / 60); }
  // A couple of loose balls bouncing off the wreck.
  const ball = buildBall(world, 690, GROUND_Y - 260);
  parts.push(ball);
  return { parts };
}

// The orb delivered: resting inside the beacon with a little bridge behind it.
export function presetDelivered(world) {
  const built = presetBridge(world);
  const orb = built.orb;
  // Teleport the orb into the beacon and settle it there.
  orb.particles[0].x = 1330; orb.particles[0].y = 700;
  orb.particles[0].px = 1330; orb.particles[0].py = 700;
  return built;
}
