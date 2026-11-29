// input.js — mouse and keyboard for Moonbridge Yard.
// The mouse places parts on a snap grid; dragging a beam sets its angle;
// E welds the two parts under the cursor; Delete removes the part under
// the cursor. Keyboard 1–9 picks tools, SPACE runs/pauses, R resets.

import { PART_CATALOG } from './parts.js';

export const GRID = 10;

export function snap(v) {
  return Math.round(v / GRID) * GRID;
}

export function makeInput() {
  return {
    mouse: { x: 0, y: 0, down: false, dragging: false, startX: 0, startY: 0 },
    keys: new Set(),
    selectedTool: 'beam',
    placeAngle: 0,
    justClicked: false,
    justPressed: new Set(), // keys pressed since last frame (edge-triggered)
  };
}

export function attachInput(input, canvas) {
  const toLocal = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toLocal(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toLocal(e);
    input.mouse.x = p.x; input.mouse.y = p.y;
    input.mouse.down = true;
    input.mouse.dragging = true;
    input.mouse.startX = p.x; input.mouse.startY = p.y;
    input.justClicked = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
    input.mouse.dragging = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.keys.add(e.code);
    input.justPressed.add(e.code);
    // Number keys pick tools.
    const tool = PART_CATALOG.find((t) => t.key === e.key);
    if (tool) input.selectedTool = tool.id;
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
}

export function endFrame(input) {
  input.justClicked = false;
  input.justPressed.clear();
}

// Which part (if any) lies under the screen point, in world coordinates.
export function partAt(parts, wx, wy) {
  let best = null;
  let bestD = Infinity;
  for (const part of parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - wx, p.y - wy);
      const reach = (part.type === 'beam' || part.type === 'steel') ? 26 : p.r + 12;
      if (d < reach && d < bestD) { bestD = d; best = part; }
    }
  }
  return best;
}
