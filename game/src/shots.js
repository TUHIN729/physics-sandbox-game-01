// shots.js — deterministic screenshot scenes for Moonbridge Yard.
// ?shot=1..4 in the URL drops the game straight into a staged moment and
// runs the physics a fixed number of steps, so every screenshot is a real
// render of the game's own code and reproducible frame for frame.
//
//   shot=1  bridge in motion — the orb rolls across a truss bridge
//   shot=2  tower mid-collapse — a quake has just hit the yard
//   shot=3  cart mid-flight — a thruster cart jumps the chasm
//   shot=4  delivered — the orb rests in the beacon, job done

import { stepWorld } from './physics.js';
import { removePart } from './parts.js';
import { LEVELS, buildTerrain, presetBridge, presetCart, presetTower, presetDelivered } from './levels.js';

const DT = 1 / 60;

// resetLevel already places one orb at the level's start; the presets build
// their own, so drop the starter orb first — one orb per yard, always.
function dropStarterOrb(game) {
  if (game.orb) {
    removePart(game.world, game.orb);
    game.parts = game.parts.filter((p) => p !== game.orb);
    game.orb = null;
  }
}

function runSteps(game, n) {
  for (let i = 0; i < n; i++) {
    game.applyThrusters(DT);
    stepWorld(game.world, DT);
    game.afterStep(DT);
  }
}

export function applyShot(game, shot) {
  if (shot === 1) {
    game.resetLevel(0);
    dropStarterOrb(game);
    const built = presetBridge(game.world);
    game.parts.push(...built.parts);
    game.orb = built.orb;
    game.budgetSpent = 22;
    game.running = true;
    // Let the orb roll a little way across the bridge.
    runSteps(game, 150);
    game.message = 'The bridge holds — the orb is rolling across!';
    return true;
  }
  if (shot === 2) {
    game.resetLevel(2);
    const built = presetTower(game.world);
    game.parts.push(...built.parts);
    game.budgetSpent = 24;
    game.running = true;
    // One hard quake, then let the wreck settle mid-fall.
    game.startQuake();
    runSteps(game, 70);
    game.message = 'QUAKE! Hold together!';
    return true;
  }
  if (shot === 3) {
    game.resetLevel(0);
    dropStarterOrb(game);
    const built = presetCart(game.world);
    game.parts.push(...built.parts);
    game.orb = built.orb;
    game.thrusters.push(built.thruster);
    game.budgetSpent = 18;
    game.running = true;
    runSteps(game, 30);
    game.message = 'Thruster cart, mid-flight over the chasm!';
    return true;
  }
  if (shot === 4) {
    game.resetLevel(0);
    dropStarterOrb(game);
    const built = presetDelivered(game.world);
    game.parts.push(...built.parts);
    game.orb = built.orb;
    game.budgetSpent = 22;
    game.running = true;
    game.state = 'won';
    game.winTime = 0;
    runSteps(game, 30);
    game.message = '★ PAYLOAD DELIVERED ★';
    return true;
  }
  return false;
}
