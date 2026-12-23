// Ötüken - the ritual that opens the titan gate (owner 2026-12-23: a holy man of the player's own people performs his
// ritual at the gate for one minute, only then a titan can come out). One ritual, one titan. He has to stay at the
// gate; when he leaves or falls the work of the ritual fades again. Pure simulation: no DOM, no three, deterministic.
// On the gate: ritual (ticks done), ritualMax (0: none begun), ritualBy (the unit at it now, 0: nobody).
import { datan2, dhypot } from './dmath.js';

export const RITE_UNIT = 'ayinci', RITE_GATE = 'otuken', RITE_S = 60, RITE_TICKS = 1200;   // (20 ticks a second)
const RATE = RITE_TICKS / RITE_S, FADE = RATE / 2, AT = 0.9;

export const ritualReady = (b) => !!b && b.ritualMax > 0 && b.ritual >= b.ritualMax;
const tell = (g, name, b) => g.events.emit(name, { id: b.id, owner: b.owner, x: b.x, z: b.z });
// his place before the gate (the gate looks to +z, and turns in quarters)
export function ritualSpot(g, b) {
  const r = (b.rot | 0) & 3, d = b.size / 2 + 1.3, dx = r === 1 ? 1 : r === 3 ? -1 : 0, dz = r === 0 ? 1 : r === 2 ? -1 : 0;
  return g._freeNear(b.x + dx * d, b.z + dz * d, b.owner);
}
const atGate = (g, b, not) => g.units.find((u) => u !== not && !u.dead && u.owner === b.owner && u.type === RITE_UNIT && u.order && u.order.type === 'ritual' && u.order.targetId === b.id);
// one of ids (the nearest) goes to gate b and begins; false when nobody can or the gate is ready already
export function ritualOrder(g, ids, gateId, queue = false) {
  const b = g.entities.get(gateId); if (!b || b.dead || b.kind !== 'building' || b.type !== RITE_GATE || !b.done || ritualReady(b)) return false;
  const us = g._live(ids).filter((u) => u.type === RITE_UNIT && u.owner === b.owner && !u.aboard && !u.garrisoned); if (!us.length) return false;
  const now = atGate(g, b, null); if (now) return us.includes(now);   // (somebody is at it: he is not disturbed)
  us.sort((a, c) => dhypot(a.x - b.x, a.z - b.z) - dhypot(c.x - b.x, c.z - b.z) || a.id - c.id);
  const s = ritualSpot(g, b);
  g._setOrder(us[0], { type: 'ritual', targetId: b.id, x: s.x, z: s.z }, queue);
  return true;
}
export function ritualStep(g, u, o, dt) {
  const b = g.entities.get(o.targetId);
  if (!b || b.dead || !b.done || b.owner !== u.owner || ritualReady(b)) return g._next(u);
  const by = b.ritualBy && b.ritualBy !== u.id ? g.entities.get(b.ritualBy) : null;
  if (by && !by.dead && by.order && by.order.type === 'ritual' && by.order.targetId === b.id) return g._next(u);
  if (dhypot(u.x - o.x, u.z - o.z) > AT) { g._navPt(u, o.x, o.z, dt, 0.4); return; }
  u.state = 'ritual'; u.anim = 'idle'; u.path = null; u.rot = datan2(b.x - u.x, b.z - u.z);
  if (!b.ritualMax) { b.ritualMax = RITE_TICKS; b.ritual = 0; }
  if (b.ritualBy !== u.id) { b.ritualBy = u.id; tell(g, 'ritual-start', b); }
  b.ritual = Math.min(b.ritualMax, b.ritual + dt * RATE * (g.devFast && b.owner === g.me ? 30 : 1)); b.ritT = g.time;
  if (b.ritual < b.ritualMax) return;
  b.ritualBy = 0; tell(g, 'ritual-done', b); g._next(u);
}
// every tick for a gate with a ritual: nobody there any more -> it stops and fades
export function ritualFade(g, b, dt) {
  if (!b.ritualMax || ritualReady(b) || g.time - (b.ritT || 0) < 0.25) return;
  if (b.ritualBy) { b.ritualBy = 0; tell(g, 'ritual-stop', b); }
  b.ritual -= dt * FADE; if (b.ritual <= 0) { b.ritual = 0; b.ritualMax = 0; }
}
// the ritual is used up by the titan that is called; a cancelled call gives it back
export function ritualUse(b) { b.ritual = 0; b.ritualMax = 0; b.ritualBy = 0; }
export function ritualBack(b) { b.ritualMax = RITE_TICKS; b.ritual = RITE_TICKS; b.ritualBy = 0; }
