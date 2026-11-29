// physics.js — a small Verlet particle engine for Moonbridge Yard.
// Every solid thing in the world is a set of particles tied together by
// distance constraints. That is the whole trick: beams, blocks, ropes and
// wheels are all just particles + sticks, so a structure can bend, sag and
// snap apart exactly the way a real one would. No library, no canvas
// dependency: this file only moves numbers around.

export const GRAVITY = 1400; // px / s^2, tuned so a 60px beam falls like it has weight

export function makeParticle(x, y, radius, mass, pinned = false) {
  return {
    x, y, px: x, py: y, // current and previous position (Verlet)
    ax: 0, ay: 0, // accumulated acceleration this step
    r: radius,
    invMass: pinned ? 0 : 1 / mass,
    pinned,
    id: -1,
  };
}

// A distance constraint ("stick") between two particles. stiffness 1 is
// rigid, lower is springy. breakAt is the strain (stretch / rest length)
// beyond which the stick snaps; Infinity means it never breaks.
// thick is the stick's collision radius: a beam is a solid bar, not a line,
// so other particles rest on it along its whole length.
export function makeStick(a, b, stiffness = 1, breakAt = Infinity, kind = 'wood') {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const thick = kind === 'weld' ? 0 : kind === 'rope' ? 3 : kind === 'steel' ? 8 : 7;
  return {
    a, b,
    rest: Math.hypot(dx, dy),
    stiffness,
    breakAt,
    kind,
    thick,
    broken: false,
    strain: 0,
  };
}

export function makeWorld(width, height) {
  return {
    width, height,
    particles: [],
    sticks: [],
    grounds: [], // static segments {x1,y1,x2,y2} the particles rest on
    time: 0,
    stepCount: 0,
    onBreak: null, // (stick) => void, called when a stick snaps
  };
}

export function addParticle(world, p) {
  p.id = world.particles.length;
  world.particles.push(p);
  return p;
}

export function addStick(world, s) {
  world.sticks.push(s);
  // Keep the join sets current immediately, so stick collision knows which
  // particles belong together before the first step runs.
  if (!s.a.joined) s.a.joined = new Set();
  if (!s.b.joined) s.b.joined = new Set();
  s.a.joined.add(s.b.id);
  s.b.joined.add(s.a.id);
  return s;
}

export function addGround(world, x1, y1, x2, y2) {
  world.grounds.push({ x1, y1, x2, y2 });
  return world.grounds[world.grounds.length - 1];
}

// --- integration -----------------------------------------------------------

function integrate(world, dt) {
  const dt2 = dt * dt;
  for (const p of world.particles) {
    if (p.invMass === 0) continue;
    let nx = p.x + (p.x - p.px) * 0.995 + p.ax * dt2;
    let ny = p.y + (p.y - p.py) * 0.995 + p.ay * dt2;
    // Terminal velocity: a particle faster than this crosses a ground
    // segment's whole collision band in one step and tunnels straight
    // through the floor, then falls forever. Cap the step instead.
    const vx = (nx - p.x) / dt;
    const vy = (ny - p.y) / dt;
    const speed = Math.hypot(vx, vy);
    const MAX_SPEED = 900;
    if (speed > MAX_SPEED) {
      const k = MAX_SPEED / speed;
      nx = p.x + (nx - p.x) * k;
      ny = p.y + (ny - p.y) * k;
    }
    p.px = p.x; p.py = p.y;
    p.x = nx; p.y = ny;
    p.ax = 0; p.ay = 0;
  }
}

// Is particle p joined to a particle sitting (nearly) on top of e? A joint
// often holds two coincident particles from two different parts plus a
// third part's end; only some pairs are welded, but they are all one joint,
// so none of them may collide with each other or with the joint's sticks.
function sharesJoint(world, p, e) {
  if (!p.joined) return false;
  for (const qid of p.joined) {
    const q = world.particles[qid];
    if (q && q !== p && Math.hypot(q.x - e.x, q.y - e.y) < 8) return true;
  }
  return false;
}

function applyGravity(world) {
  for (const p of world.particles) {
    if (p.invMass === 0) continue;
    p.ay += GRAVITY;
  }
}

// --- constraints -----------------------------------------------------------

function solveSticks(world, iterations) {
  for (let it = 0; it < iterations; it++) {
    for (const s of world.sticks) {
      if (s.broken) continue;
      const a = s.a, b = s.b;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - s.rest) / dist;
      // Strain is stretch relative to the stick's length, but a weld joins
      // two nearly-coincident particles (rest ~ 0): measure those against a
      // 30 px scale instead, or every weld would read as infinitely strained
      // and snap the moment the bridge sags a hair.
      s.strain = Math.abs(dist - s.rest) / Math.max(s.rest, 30);
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const wa = a.invMass / wSum;
      const wb = b.invMass / wSum;
      const cx = dx * diff * s.stiffness;
      const cy = dy * diff * s.stiffness;
      a.x += cx * wa; a.y += cy * wa;
      b.x -= cx * wb; b.y -= cy * wb;
    }
  }
}

// --- collisions ------------------------------------------------------------

// Particle against a static ground segment: push out along the normal and
// kill the velocity into the surface (with a little bounce for balls).
function collideGround(world) {
  for (const p of world.particles) {
    if (p.invMass === 0) continue;
    for (const g of world.grounds) {
      const dx = g.x2 - g.x1;
      const dy = g.y2 - g.y1;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((p.x - g.x1) * dx + (p.y - g.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = g.x1 + dx * t;
      const cy = g.y1 + dy * t;
      let nx = p.x - cx;
      let ny = p.y - cy;
      const d = Math.hypot(nx, ny);
      if (d < p.r) {
        if (d < 0.0001) { nx = 0; ny = -1; } else { nx /= d; ny /= d; }
        const push = p.r - d;
        p.x += nx * push; p.y += ny * push;
        // Friction + a small bounce: damp the velocity along the normal.
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          const bounce = p.bounce ?? 0.25;
          p.px = p.x - (vx - vn * nx * (1 + bounce)) * 0.92;
          p.py = p.y - (vy - vn * ny * (1 + bounce)) * 0.92;
        }
      }
    }
  }
}

// Particle against particle: soft circles that push apart.
function collideParticles(world) {
  const ps = world.particles;
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      // Particles joined by a stick never collide with each other, and
      // neither do two particles that share a joint (see sharesJoint).
      if (a.joined && a.joined.has(b.id)) continue;
      if (sharesJoint(world, a, b) || sharesJoint(world, b, a)) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (min - d) / d * 0.5;
        const wSum = a.invMass + b.invMass || 1;
        const wa = a.invMass / wSum;
        const wb = b.invMass / wSum;
        a.x -= dx * push * 2 * wa;
        a.y -= dy * push * 2 * wa;
        b.x += dx * push * 2 * wb;
        b.y += dy * push * 2 * wb;
      }
    }
  }
}

// Particles against sticks: a beam, a crate edge or a rope is a solid bar
// (a capsule), so a ball can roll along it instead of falling through the
// gaps between its endpoint particles.
function collideSticks(world) {
  for (const s of world.sticks) {
    if (s.broken || s.thick <= 0) continue;
    const ax = s.a.x, ay = s.a.y, bx = s.b.x, by = s.b.y;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    for (const p of world.particles) {
      if (p.invMass === 0) continue;
      if (p === s.a || p === s.b) continue;
      // Particles joined to either end of the stick belong to it (a welded
      // neighbour, a crate's own corner): never push them off their own bar.
      if (p.joined && (p.joined.has(s.a.id) || p.joined.has(s.b.id))) continue;
      // Same for a particle that shares the joint with an endpoint: it sits
      // on the same point as a welded neighbour, so the stick is its own.
      if (sharesJoint(world, p, s.a) || sharesJoint(world, p, s.b)) continue;
      let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + dx * t;
      const cy = ay + dy * t;
      let nx = p.x - cx;
      let ny = p.y - cy;
      const min = p.r + s.thick;
      const d2 = nx * nx + ny * ny;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        nx /= d; ny /= d;
        const push = min - d;
        p.x += nx * push; p.y += ny * push;
      }
    }
  }
}

// Mark pairs of particles that share a stick so they never collide.
export function rebuildJoinSets(world) {
  for (const p of world.particles) p.joined = new Set();
  for (const s of world.sticks) {
    if (s.broken) continue;
    s.a.joined.add(s.b.id);
    s.b.joined.add(s.a.id);
  }
}

// --- breaking --------------------------------------------------------------

function breakOverstrained(world) {
  for (const s of world.sticks) {
    if (s.broken) continue;
    if (s.breakAt !== Infinity && s.strain > s.breakAt) {
      s.broken = true;
      if (world.onBreak) world.onBreak(s);
    }
  }
}

// --- the step --------------------------------------------------------------

export function stepWorld(world, dt) {
  applyGravity(world);
  integrate(world, dt);
  for (let i = 0; i < 3; i++) {
    solveSticks(world, 2);
    collideGround(world);
    collideParticles(world);
    collideSticks(world);
  }
  breakOverstrained(world);
  rebuildJoinSets(world);
  world.time += dt;
  world.stepCount++;
}

// Helpers the game uses to read motion back out of Verlet particles.
export function particleVelocity(p, dt) {
  return { x: (p.x - p.px) / dt, y: (p.y - p.py) / dt };
}

export function particleSpeed(p, dt) {
  const v = particleVelocity(p, dt);
  return Math.hypot(v.x, v.y);
}

export function kickParticle(p, vx, vy, dt) {
  // Give a particle an instant velocity (used by thrusters and the quake).
  p.px = p.x - vx * dt;
  p.py = p.y - vy * dt;
}
