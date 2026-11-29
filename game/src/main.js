// main.js — Moonbridge Yard: the game itself.
// Owns the game state, the loop, placement, welding, quakes, winning and
// losing, and the screenshot hook (?shot=1..4). The physics lives in
// physics.js, the parts in parts.js, the drawing in render.js.

import { makeWorld, stepWorld, particleSpeed, kickParticle } from './physics.js';
import {
  PART_CATALOG, BEAM_LEN, buildBeam, buildBlock, buildWheel, buildBall,
  buildRope, buildThruster, buildOrb, buildPin, weldParts, removePart, partCenter,
} from './parts.js';
import { sfx, ensureAudio, setMuted, isMuted } from './audio.js';
import { drawSky, drawGround, drawPart, drawBeacon, drawToolbar, drawHud, drawAim } from './render.js';
import { makeInput, attachInput, endFrame, partAt, snap } from './input.js';
import { LEVELS, WORLD_W, WORLD_H, GROUND_Y, buildTerrain } from './levels.js';
import { applyShot } from './shots.js';

const DT = 1 / 60;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const game = {
  levelIndex: 0,
  world: null,
  parts: [],
  orb: null,
  thrusters: [],
  level: LEVELS[0],
  running: false,
  state: 'build', // build | won | lost
  budgetSpent: 0,
  message: '',
  messageUntil: 0,
  quakesLeft: 3,
  quakeTime: 0,
  shake: 0,
  confetti: [],
  sparkles: [],
  time: 0,
  frozen: false,
  nearGoal: false,
  prevSpeeds: new Map(),
  thudCooldown: 0,
  spaceHeld: false,

  get budgetLeft() {
    return this.level.budget - this.budgetSpent;
  },

  resetLevel(index) {
    this.levelIndex = index;
    this.level = LEVELS[index];
    this.world = makeWorld(WORLD_W, WORLD_H);
    buildTerrain(this.world, this.level);
    this.parts = [];
    this.orb = null;
    this.thrusters = [];
    this.running = false;
    this.state = 'build';
    this.budgetSpent = 0;
    this.quakesLeft = 3;
    this.quakeTime = 0;
    this.shake = 0;
    this.confetti = [];
    this.sparkles = [];
    this.nearGoal = false;
    this.prevSpeeds = new Map();
    this.world.onBreak = (stick) => {
      sfx.snap();
      this.burst(stick.a.x, stick.a.y, 8, '#d8a05a');
    };
    if (this.level.orbStart) {
      this.orb = buildOrb(this.world, this.level.orbStart.x, this.level.orbStart.y);
      this.parts.push(this.orb);
    }
    this.say(this.level.hint, 6);
  },

  say(text, seconds = 4) {
    this.message = text;
    this.messageUntil = this.time + seconds;
    if (statusEl) statusEl.textContent = text;
  },

  burst(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      this.sparkles.push({
        x, y,
        vx: (Math.random() - 0.5) * 320,
        vy: -Math.random() * 260,
        life: 0.5 + Math.random() * 0.4,
        color,
      });
    }
  },

  startQuake() {
    if (this.quakeTime > 0) return;
    this.quakeTime = 0.8;
    this.shake = 14;
    sfx.quake();
    this.say('QUAKE!', 1.5);
    if (this.level.id === 'quake') this.quakesLeft = Math.max(0, this.quakesLeft - 1);
  },

  // Thrusters push while the sim runs.
  applyThrusters(dt) {
    for (const t of this.thrusters) {
      const p = t.particles[0];
      const power = 2600;
      t.thrusting = this.running;
      t.flame = this.running ? 1 : 0;
      if (!this.running) continue;
      const fx = Math.cos(t.angle) * power;
      const fy = Math.sin(t.angle) * power;
      p.ax += fx * p.invMass;
      p.ay += fy * p.invMass;
    }
  },

  // Runs once per physics step, after the world steps.
  afterStep(dt) {
    if (this.quakeTime > 0) {
      this.quakeTime -= dt;
      for (const p of this.world.particles) {
        if (p.invMass === 0) continue;
        kickParticle(p, (Math.random() - 0.5) * 150, (Math.random() - 0.5) * 40, dt);
      }
      this.shake = Math.max(0, this.shake - dt * 30);
    }
    // Impact thuds: a particle that suddenly slows down has hit something.
    this.thudCooldown -= dt;
    for (const p of this.world.particles) {
      const speed = particleSpeed(p, dt);
      const prev = this.prevSpeeds.get(p.id) ?? speed;
      if (this.thudCooldown <= 0 && prev - speed > 320 && speed < prev) {
        sfx.thud(Math.min(1, (prev - speed) / 900));
        this.thudCooldown = 0.12;
      }
      this.prevSpeeds.set(p.id, speed);
    }
    // Wheel spin follows travel.
    for (const part of this.parts) {
      if (part.type === 'wheel') {
        const p = part.particles[0];
        part.roll = (part.roll || 0) + (p.x - (part.lastX ?? p.x)) / p.r;
        part.lastX = p.x;
      }
    }
    // Win / lose checks.
    if (this.orb && this.state === 'build' && this.level.beacon) {
      const c = partCenter(this.orb);
      const b = this.level.beacon;
      const d = Math.hypot(c.x - b.x, c.y - b.y);
      this.nearGoal = d < 170;
      if (this.nearGoal && d < 120 && (this.nearGoalAt ?? 0) + 1 < this.time) {
        this.nearGoalAt = this.time;
        sfx.nearGoal();
      }
      if (d < b.r + 8) {
        this.state = 'won';
        sfx.win();
        this.say('★ PAYLOAD DELIVERED ★', 6);
        for (let i = 0; i < 130; i++) {
          this.confetti.push({
            x: b.x + (Math.random() - 0.5) * 220,
            y: b.y - 40 - Math.random() * 160,
            vx: (Math.random() - 0.5) * 240,
            vy: -60 - Math.random() * 200,
            life: 1.6 + Math.random(),
            color: ['#ffd76a', '#7dff9e', '#5ec8ff', '#ff8a7a'][i % 4],
          });
        }
      } else if (c.y > WORLD_H - 12 || c.x < -40 || c.x > WORLD_W + 40) {
        this.state = 'lost';
        sfx.lose();
        this.say('The orb is lost — press R to rebuild.', 6);
      }
    }
    // Quake Yard scoring: after the last quake settles, height is the score.
    if (this.level.id === 'quake' && this.quakesLeft === 0 && this.quakeTime <= 0 && this.state === 'build') {
      let top = GROUND_Y;
      for (const part of this.parts) {
        for (const p of part.particles) top = Math.min(top, p.y);
      }
      const height = Math.round(GROUND_Y - top);
      this.state = 'won';
      this.say(`Quakes survived! Tower height: ${height} px — press R to build taller.`, 8);
      sfx.win();
    }
    this.updateEffects(dt);
  },

  // Confetti + sparkles fall and fade. Safe to run with dt = 0.
  updateEffects(dt) {
    for (const c of this.confetti) {
      c.vy += 500 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < WORLD_H + 20);
    for (const s of this.sparkles) {
      s.vy += 700 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
    }
    this.sparkles = this.sparkles.filter((s) => s.life > 0);
  },
};

const input = makeInput();
attachInput(input, canvas);

// --- placement -------------------------------------------------------------

function toolCost(id) {
  return PART_CATALOG.find((t) => t.id === id).cost;
}

function placePart(toolId, wx, wy, angle) {
  const cost = toolCost(toolId);
  if (game.budgetLeft < cost) {
    game.say(`Not enough budget — that part costs ${cost}.`, 3);
    return;
  }
  let part = null;
  const w = game.world;
  if (toolId === 'beam') part = buildBeam(w, wx, wy, angle, 'wood');
  else if (toolId === 'steel') part = buildBeam(w, wx, wy, angle, 'steel');
  else if (toolId === 'block') part = buildBlock(w, wx, wy, angle);
  else if (toolId === 'wheel') part = buildWheel(w, wx, wy);
  else if (toolId === 'ball') part = buildBall(w, wx, wy);
  else if (toolId === 'rope') part = buildRope(w, wx, wy);
  else if (toolId === 'thrust') { part = buildThruster(w, wx, wy, angle); game.thrusters.push(part); }
  else if (toolId === 'orb') {
    if (!game.level.beacon) { game.say('This yard has no orb to deliver.', 3); return; }
    if (game.orb) removePart(w, game.orb);
    part = buildOrb(w, wx, wy);
    game.orb = part;
  } else if (toolId === 'pin') part = buildPin(w, wx, wy);
  if (!part) return;
  game.parts.push(part);
  game.budgetSpent += cost;
  sfx.place();
  // Auto-weld: a new part placed touching another snaps to it.
  for (const other of game.parts) {
    if (other === part) continue;
    if (weldParts(w, part, other)) { sfx.weld(); break; }
  }
}

function deleteAt(wx, wy) {
  const part = partAt(game.parts, wx, wy);
  if (!part) return;
  if (part === game.orb) {
    game.say('The orb cannot be deleted — move it instead.', 3);
    return;
  }
  game.thrusters = game.thrusters.filter((t) => t !== part);
  removePart(game.world, part);
  game.parts = game.parts.filter((p) => p !== part);
  const refundId = { wood: 'beam', steel: 'steel', block: 'block', wheel: 'wheel', ball: 'ball', rope: 'rope', thrust: 'thrust', pin: 'pin' }[part.type];
  if (refundId) game.budgetSpent = Math.max(0, game.budgetSpent - toolCost(refundId));
  sfx.place();
}

function weldAt(wx, wy) {
  const part = partAt(game.parts, wx, wy);
  if (!part) { game.say('Weld: click a part first.', 2); return; }
  let best = null;
  let bestD = Infinity;
  for (const other of game.parts) {
    if (other === part) continue;
    const c = partCenter(other);
    const d = Math.hypot(c.x - wx, c.y - wy);
    if (d < bestD) { bestD = d; best = other; }
  }
  if (best && weldParts(game.world, part, best)) {
    sfx.weld();
    game.say('Welded!', 1.5);
  } else {
    game.say('Too far apart to weld — place parts closer.', 2.5);
  }
}

// --- camera ----------------------------------------------------------------

function camera() {
  const w = canvas.width;
  const h = canvas.height;
  const s = Math.min(w / WORLD_W, (h - 150) / WORLD_H);
  const ox = (w - WORLD_W * s) / 2;
  const oy = 64 + ((h - 150) - WORLD_H * s) / 2;
  return { x: -ox / s + (Math.random() - 0.5) * game.shake, y: -oy / s + (Math.random() - 0.5) * game.shake, s };
}

function toWorld(cam, sx, sy) {
  return { x: sx / cam.s + cam.x, y: sy / cam.s + cam.y };
}

// --- main loop -------------------------------------------------------------

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;

  // Resize to the window (cheap: only when it changed).
  const cw = window.innerWidth;
  const ch = window.innerHeight;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const cam = camera();

  // Keyboard (edge-triggered).
  for (const code of input.justPressed) {
    ensureAudio();
    if (code === 'Space') {
      game.running = !game.running;
      game.say(game.running ? 'Simulation running — SPACE to pause and build.' : 'Paused — build away.', 2.5);
    } else if (code === 'KeyR') {
      game.resetLevel(game.levelIndex);
    } else if (code === 'KeyQ') {
      game.startQuake();
    } else if (code === 'KeyE') {
      const p = toWorld(cam, input.mouse.x, input.mouse.y);
      weldAt(p.x, p.y);
    } else if (code === 'Delete' || code === 'Backspace') {
      const p = toWorld(cam, input.mouse.x, input.mouse.y);
      deleteAt(p.x, p.y);
    } else if (code === 'KeyM') {
      setMuted(!isMuted());
      game.say(isMuted() ? 'Sound off.' : 'Sound on.', 1.5);
    } else if (code === 'BracketLeft') {
      game.resetLevel((game.levelIndex + 2) % LEVELS.length);
    } else if (code === 'BracketRight') {
      game.resetLevel((game.levelIndex + 1) % LEVELS.length);
    }
  }
  // Mouse: click the toolbar to pick a tool, click the yard to place.
  if (input.justClicked && input.mouse.y >= canvas.height - 86) {
    const slotW = Math.min(118, (canvas.width - 24) / PART_CATALOG.length);
    const idx = Math.floor((input.mouse.x - 12) / slotW);
    if (idx >= 0 && idx < PART_CATALOG.length) input.selectedTool = PART_CATALOG[idx].id;
  }
  const mouseInWorld = input.mouse.y < canvas.height - 86 && input.mouse.y > 64;
  if (input.justClicked && mouseInWorld) {
    ensureAudio();
    const p = toWorld(cam, input.mouse.x, input.mouse.y);
    if (game.running) {
      game.say('Pause the sim (SPACE) to build.', 2);
    } else if (input.mouse.down) {
      input.mouse.placing = true;
    }
  }
  if (!input.mouse.down && input.mouse.placing) {
    input.mouse.placing = false;
    const p0 = toWorld(cam, input.mouse.startX, input.mouse.startY);
    const p1 = toWorld(cam, input.mouse.x, input.mouse.y);
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy);
    const tool = input.selectedTool;
    if (tool === 'beam' || tool === 'steel') {
      const angle = dist > 12 ? Math.atan2(dy, dx) : 0;
      const mx = (p0.x + p1.x) / 2;
      const my = (p0.y + p1.y) / 2;
      placePart(tool, snap(mx), snap(my), angle);
    } else {
      placePart(tool, snap(p1.x), snap(p1.y), 0);
    }
  }

  // Step the world.
  if (game.running && !game.frozen) {
    game.applyThrusters(DT);
    stepWorld(game.world, DT);
    game.afterStep(DT);
  } else {
    // Even paused, let confetti fall.
    game.updateEffects(dt);
  }

  // --- draw ---
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawSky(ctx, canvas.width, canvas.height, game.time);
  drawGround(ctx, game.world, cam);
  drawBeacon(ctx, game.level.beacon, cam, game.time, game.nearGoal);
  for (const part of game.parts) drawPart(ctx, part, cam, game.time);
  // Aim ghost while dragging a beam.
  if (input.mouse.placing && (input.selectedTool === 'beam' || input.selectedTool === 'steel')) {
    const p0 = toWorld(cam, input.mouse.startX, input.mouse.startY);
    const p1 = toWorld(cam, input.mouse.x, input.mouse.y);
    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2;
    const angle = Math.hypot(p1.x - p0.x, p1.y - p0.y) > 12 ? Math.atan2(p1.y - p0.y, p1.x - p0.x) : 0;
    drawAim(ctx, (mx - cam.x) * cam.s, (my - cam.y) * cam.s, angle, game.budgetLeft >= toolCost(input.selectedTool));
  }
  // Sparkles and confetti.
  for (const s of game.sparkles) {
    ctx.globalAlpha = Math.max(0, s.life * 2);
    ctx.fillStyle = s.color;
    ctx.fillRect((s.x - cam.x) * cam.s - 2, (s.y - cam.y) * cam.s - 2, 4, 4);
  }
  for (const c of game.confetti) {
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = c.color;
    ctx.fillRect((c.x - cam.x) * cam.s - 3, (c.y - cam.y) * cam.s - 2, 6, 4);
  }
  ctx.globalAlpha = 1;
  drawHud(ctx, canvas.width, game.level, game.state, game.time < game.messageUntil ? game.message : '');
  drawToolbar(ctx, canvas.width, canvas.height, input.selectedTool, game.budgetLeft, game.running);

  endFrame(input);
  requestAnimationFrame(frame);
}

// --- boot ------------------------------------------------------------------

game.resetLevel(0);
const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) {
  applyShot(game, shot);
  game.frozen = true; // hold the staged moment for the screenshot
  document.title = `Moonbridge Yard — shot ${shot}`;
}
requestAnimationFrame(frame);
