// render.js — everything the player sees: the dusk sky over the yard, the
// cliffs, the wooden and steel parts with grain and rivets, the glowing
// beacon, the toolbar and the HUD. All drawing is plain canvas 2D.

import { PART_CATALOG } from './parts.js';

const SKY_TOP = '#1b2a4a';
const SKY_MID = '#3b4a6b';
const SKY_LOW = '#e8875a';

export function drawSky(ctx, w, h, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, SKY_TOP);
  g.addColorStop(0.55, SKY_MID);
  g.addColorStop(1, SKY_LOW);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // A low sun and a few drifting stars.
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.2, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,217,160,0.25)';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.2, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 24; i++) {
    const sx = (i * 137.5) % w;
    const sy = ((i * 89.3) % (h * 0.4));
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.globalAlpha = tw * 0.8;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // A ringed planet low in the sky, so the yard feels off-world.
  const px = w * 0.2, py = h * 0.3;
  ctx.fillStyle = 'rgba(200,180,220,0.5)';
  ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(220,200,240,0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(px, py, 30, 8, -0.4, 0, Math.PI * 2); ctx.stroke();
}

export function drawGround(ctx, world, cam) {
  ctx.lineCap = 'round';
  for (const g of world.grounds) {
    const x1 = (g.x1 - cam.x) * cam.s, y1 = (g.y1 - cam.y) * cam.s;
    const x2 = (g.x2 - cam.x) * cam.s, y2 = (g.y2 - cam.y) * cam.s;
    // Rock face.
    ctx.strokeStyle = '#4a3b2e';
    ctx.lineWidth = 26 * cam.s;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // Grassy top edge.
    ctx.strokeStyle = '#5d8a4a';
    ctx.lineWidth = 7 * cam.s;
    ctx.beginPath(); ctx.moveTo(x1, y1 - 11 * cam.s); ctx.lineTo(x2, y2 - 11 * cam.s); ctx.stroke();
    // Speckles of stone.
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    const len = Math.hypot(x2 - x1, y2 - y1);
    for (let d = 14; d < len; d += 34) {
      const t = d / len;
      ctx.fillRect(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + 4 * cam.s, 5 * cam.s, 3 * cam.s);
    }
  }
}

function beamAngle(part) {
  const [a, b] = part.particles;
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function drawBeam(ctx, part, cam) {
  const [a, b] = part.particles;
  const x1 = (a.x - cam.x) * cam.s, y1 = (a.y - cam.y) * cam.s;
  const x2 = (b.x - cam.x) * cam.s, y2 = (b.y - cam.y) * cam.s;
  const steel = part.type === 'steel';
  const w = (steel ? 15 : 13) * cam.s;
  ctx.strokeStyle = steel ? '#7d8aa0' : '#a9743f';
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  // Grain / rivets along the beam.
  ctx.strokeStyle = steel ? '#5d6b82' : '#8a5a2b';
  ctx.lineWidth = 2 * cam.s;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(mx, my); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.fillStyle = steel ? '#3d4a5e' : '#6e4520';
  for (const [px, py] of [[x1, y1], [x2, y2], [mx, my]]) {
    ctx.beginPath(); ctx.arc(px, py, 3.4 * cam.s, 0, Math.PI * 2); ctx.fill();
  }
  // Strain glow: a beam near its breaking point flushes red.
  const s = part.sticks[0];
  if (s && !s.broken && s.strain > 0.02) {
    ctx.strokeStyle = `rgba(255,60,40,${Math.min(0.85, s.strain * 14)})`;
    ctx.lineWidth = (w + 5) * cam.s * 0.4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
}

function drawBlock(ctx, part, cam) {
  const pts = part.particles.map((p) => [(p.x - cam.x) * cam.s, (p.y - cam.y) * cam.s]);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = '#b98a4e';
  ctx.fill();
  ctx.strokeStyle = '#7a5426';
  ctx.lineWidth = 3 * cam.s;
  ctx.stroke();
  // Cross planks.
  ctx.strokeStyle = 'rgba(122,84,38,0.7)';
  ctx.lineWidth = 2 * cam.s;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[3][0], pts[3][1]); ctx.stroke();
}

function drawWheel(ctx, part, cam) {
  const p = part.particles[0];
  const x = (p.x - cam.x) * cam.s, y = (p.y - cam.y) * cam.s;
  const r = p.r * cam.s;
  ctx.fillStyle = '#2c2f36';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 2.5 * cam.s;
  const rot = part.roll || 0;
  for (let i = 0; i < 3; i++) {
    const a = rot + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85);
    ctx.stroke();
  }
}

function drawBall(ctx, part, cam) {
  const p = part.particles[0];
  const x = (p.x - cam.x) * cam.s, y = (p.y - cam.y) * cam.s;
  const r = p.r * cam.s;
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#ff8a7a');
  g.addColorStop(1, '#c23b2e');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2 * cam.s;
  ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0.6, 2.2); ctx.stroke();
}

function drawRope(ctx, part, cam) {
  const pts = part.particles.map((p) => [(p.x - cam.x) * cam.s, (p.y - cam.y) * cam.s]);
  ctx.strokeStyle = '#d8c08a';
  ctx.lineWidth = 3.5 * cam.s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.fillStyle = '#8a6f3a';
  ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], 5 * cam.s, 0, Math.PI * 2); ctx.fill();
}

function drawThruster(ctx, part, cam) {
  const p = part.particles[0];
  const x = (p.x - cam.x) * cam.s, y = (p.y - cam.y) * cam.s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(part.angle + Math.PI / 2);
  ctx.fillStyle = '#3d4a5e';
  ctx.beginPath();
  ctx.moveTo(-11 * cam.s, 0); ctx.lineTo(11 * cam.s, 0);
  ctx.lineTo(7 * cam.s, 14 * cam.s); ctx.lineTo(-7 * cam.s, 14 * cam.s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath(); ctx.arc(0, -2 * cam.s, 6 * cam.s, 0, Math.PI * 2); ctx.fill();
  if (part.thrusting) {
    const fl = (14 + Math.random() * 14 + part.flame * 8) * cam.s;
    const g = ctx.createLinearGradient(0, 14 * cam.s, 0, 14 * cam.s + fl);
    g.addColorStop(0, '#ffd76a');
    g.addColorStop(0.5, '#ff7a3c');
    g.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-7 * cam.s, 14 * cam.s);
    ctx.lineTo(7 * cam.s, 14 * cam.s);
    ctx.lineTo(0, 14 * cam.s + fl);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawOrb(ctx, part, cam, time) {
  const p = part.particles[0];
  const x = (p.x - cam.x) * cam.s, y = (p.y - cam.y) * cam.s;
  const r = p.r * cam.s;
  const pulse = 1 + 0.12 * Math.sin(time * 4);
  const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 2.1 * pulse);
  g.addColorStop(0, 'rgba(120,240,255,0.9)');
  g.addColorStop(0.45, 'rgba(60,180,255,0.55)');
  g.addColorStop(1, 'rgba(60,180,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 2.1 * pulse, 0, Math.PI * 2); ctx.fill();
  const core = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  core.addColorStop(0, '#e8fbff');
  core.addColorStop(0.6, '#5ec8ff');
  core.addColorStop(1, '#1a6fd4');
  ctx.fillStyle = core;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function drawPin(ctx, part, cam) {
  const p = part.particles[0];
  const x = (p.x - cam.x) * cam.s, y = (p.y - cam.y) * cam.s;
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath(); ctx.arc(x, y, 8 * cam.s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a5426';
  ctx.lineWidth = 2 * cam.s;
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(x, y, 3 * cam.s, 0, Math.PI * 2); ctx.fill();
}

export function drawPart(ctx, part, cam, time) {
  if (part.type === 'wood' || part.type === 'steel') drawBeam(ctx, part, cam);
  else if (part.type === 'block') drawBlock(ctx, part, cam);
  else if (part.type === 'wheel') drawWheel(ctx, part, cam);
  else if (part.type === 'ball') drawBall(ctx, part, cam);
  else if (part.type === 'rope') drawRope(ctx, part, cam);
  else if (part.type === 'thrust') drawThruster(ctx, part, cam);
  else if (part.type === 'orb') drawOrb(ctx, part, cam, time);
  else if (part.type === 'pin') drawPin(ctx, part, cam);
  // Welds: draw the connector line first, then the bolt at its middle, so
  // a wheel hanging 40 px below its deck still reads as attached.
  for (const s of part.sticks) {
    if (s.kind !== 'weld' || s.broken) continue;
    const ax = (s.a.x - cam.x) * cam.s, ay = (s.a.y - cam.y) * cam.s;
    const bx = (s.b.x - cam.x) * cam.s, by = (s.b.y - cam.y) * cam.s;
    ctx.strokeStyle = 'rgba(220,220,220,0.65)';
    ctx.lineWidth = 2 * cam.s;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath(); ctx.arc(mx, my, 3 * cam.s, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawBeacon(ctx, beacon, cam, time, orbNear) {
  if (!beacon) return;
  const x = (beacon.x - cam.x) * cam.s, y = (beacon.y - cam.y) * cam.s;
  const r = beacon.r * cam.s;
  const pulse = 1 + 0.1 * Math.sin(time * 3);
  const g = ctx.createRadialGradient(x, y, 4, x, y, r * 1.8 * pulse);
  g.addColorStop(0, orbNear ? 'rgba(140,255,170,0.85)' : 'rgba(255,220,120,0.8)');
  g.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 1.8 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = orbNear ? '#7dff9e' : '#ffd76a';
  ctx.lineWidth = 4 * cam.s;
  ctx.setLineDash([10 * cam.s, 8 * cam.s]);
  ctx.beginPath(); ctx.arc(x, y, r * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = orbNear ? '#7dff9e' : '#ffd76a';
  ctx.font = `bold ${Math.round(15 * cam.s)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('BEACON', x, y - r - 10 * cam.s);
}

// --- toolbar + HUD (screen space, not world space) -------------------------

const TOOLBAR_H = 86;

export function drawToolbar(ctx, w, h, selected, budgetLeft, running) {
  const y = h - TOOLBAR_H;
  ctx.fillStyle = 'rgba(16,22,38,0.92)';
  ctx.fillRect(0, y, w, TOOLBAR_H);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, y, w, 1);
  const slotW = Math.min(118, (w - 24) / PART_CATALOG.length);
  PART_CATALOG.forEach((tool, i) => {
    const x = 12 + i * slotW;
    const sel = tool.id === selected;
    ctx.fillStyle = sel ? '#e8b64c' : 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(x, y + 10, slotW - 8, 62, 9);
    ctx.fill();
    ctx.fillStyle = sel ? '#1b2338' : '#f2f2f2';
    ctx.font = `bold ${sel ? 13 : 12}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(tool.name, x + (slotW - 8) / 2, y + 32);
    ctx.fillStyle = sel ? '#5a4a1a' : 'rgba(255,255,255,0.55)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`[${tool.key}]  cost ${tool.cost}`, x + (slotW - 8) / 2, y + 50);
    ctx.fillText(running ? 'sim running' : 'build mode', x + (slotW - 8) / 2, y + 64);
  });
  ctx.fillStyle = '#f2f2f2';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Parts budget: ${budgetLeft}`, w - 16, y + 30);
}

export function drawHud(ctx, w, level, state, message) {
  ctx.fillStyle = 'rgba(16,22,38,0.85)';
  ctx.fillRect(0, 0, w, 64);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MOONBRIDGE YARD', 16, 26);
  ctx.fillStyle = '#f2f2f2';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(level.name, 16, 48);
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = state === 'won' ? '#7dff9e' : '#ffd76a';
  ctx.fillText(state === 'won' ? '★ DELIVERED ★' : state === 'lost' ? 'ORB LOST — press R' : level.goal, w - 16, 26);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('SPACE run/pause · R reset · Q quake · E weld · Del delete · 1–9 tools · M mute', w - 16, 48);
  if (message) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(16,22,38,0.9)';
    const tw = ctx.measureText(message).width + 36;
    ctx.beginPath();
    ctx.roundRect((w - tw) / 2, 76, tw, 34, 9);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(message, w / 2, 99);
  }
}

export function drawAim(ctx, x, y, angle, valid) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = valid ? 'rgba(125,255,158,0.9)' : 'rgba(255,90,70,0.9)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.strokeRect(-45, -7, 90, 14);
  ctx.setLineDash([]);
  ctx.fillStyle = valid ? '#7dff9e' : '#ff5a46';
  ctx.beginPath(); ctx.arc(45, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
