// Ötüken - the stable's horses, sculpted (owner 2026-12-16: "şu çiftlikteki atları bi düzelt gerçekçi olsun çok kötü
// duruyor"). Like the wolf's head (wolf-head.js) they are not built from boxes: each part is a signed distance field
// (a barrel with a deep chest, withers, a round croup, shoulder and thigh muscles, an arched neck; a head with a
// tapering face, cheeks, a muzzle and pricked ears; legs with knees / hocks, thin cannons, fetlocks and hooves; a mane
// and a full tail) turned into a smooth mesh once and shared by every stable. The pivots are those of makeHorse
// (entities.js): hbody (the body), hhead (the neck and head, at the neck's root, turned down to graze) and the four legs hl (at
// x ±.1, y .48, z ±.3), so herdAnim walks and grazes them as before. The same height and length as the boxed horse.
// A look only: nothing in the game reads it.
import * as THREE from 'three';
import { smin, ell, rcone, mesh } from './wolf-head.js';

// the barrel, chest, croup, neck (no head, no legs below the body), in the hbody space
function bodySdf(x, y, z) {
  const ax = Math.abs(x);
  let d = ell(x, y, z, 0, .62, -.02, .15, .15, .34);              // barrel
  d = smin(d, ell(x, y, z, 0, .6, .25, .14, .17, .17), .08);       // deep chest
  d = smin(d, ell(x, y, z, 0, .65, -.29, .15, .15, .19), .08);     // hindquarters
  d = smin(d, ell(x, y, z, 0, .73, -.3, .12, .07, .15), .05);      // croup
  d = smin(d, ell(x, y, z, 0, .73, .2, .08, .08, .15), .06);       // withers
  d = smin(d, ell(x, y, z, 0, .55, -.02, .13, .09, .24), .06);     // belly
  d = smin(d, ell(ax, y, z, .095, .56, .27, .06, .14, .1), .05);   // shoulders, down into the forearms
  d = smin(d, ell(ax, y, z, .095, .56, -.3, .065, .15, .13), .05); // thighs, down into the gaskins
  d = smin(d, ell(x, y, z, 0, .72, .34, .1, .14, .13), .07);       // the neck's root (the neck is the head's: see below)
  return d;
}
// the neck and head, in the hhead space: the pivot is at the neck's root (0 .74 .34 in the body), so a grazing horse
// lowers its whole neck. Q is the poll. (owner 2026-12-16: "atların başı garip yapay duruyor") the head is laid out on
// its own axis as a horse's is: D runs from the poll down to the nose at about 50° below the horizontal, N square to
// it toward the jaw. On that frame: a cranium with brow ridges, the big round plates of the jaw (the jowls) low at the
// back, a straight nasal line, a deep muzzle with a chin and nostrils, leaf ears at the poll. The neck is a tapering
// wedge, its crest running to the poll and its underside to the throat behind the jowls.
const Q = [0, .3, .3], D = [0, -.707, .707], N = [0, -.707, -.707];
const at = (u, v) => [0, Q[1] + D[1] * u + N[1] * v, Q[2] + D[2] * u + N[2] * v];   // a point of the head frame (x = 0)
const T = at(.1, .1);   // the throat, behind the jowls
function headOnly(x, y, z) {
  const ax = Math.abs(x), py = y - Q[1], pz = z - Q[2];
  const u = py * D[1] + pz * D[2], v = py * N[1] + pz * N[2];   // along the head, toward the jaw
  let d = ell(x, u, v, 0, .05, 0, .052, .075, .055);                    // cranium
  d = smin(d, ell(ax, u, v, .04, .065, -.024, .02, .032, .02), .02);     // brow ridges over the eyes
  d = smin(d, ell(x, u, v, 0, .1, .04, .043, .065, .055), .04);         // the jaw between the jowls
  d = smin(d, ell(ax, u, v, .026, .105, .052, .03, .062, .055), .035);  // jowls, the jaw's round plates
  d = smin(d, rcone(x, u, v, 0, .12, .06, 0, .27, .05, .04, .028), .04); // the lower jaw's edge, jowl to chin
  d = smin(d, ell(x, u, v, 0, .19, .0, .04, .12, .046), .04);           // the face: a straight nasal line
  d = smin(d, ell(x, u, v, 0, .285, .018, .041, .05, .05), .03);        // muzzle
  d = smin(d, ell(x, u, v, 0, .29, .058, .028, .03, .02), .02);         // chin and lower lip
  d = -smin(-d, ell(ax, u, v, .028, .305, .004, .012, .019, .013), .012);   // nostrils
  // ears: leaves at the poll, up and a little forward and out
  d = smin(d, rcone(ax, y, z, .03, Q[1] - .005, Q[2] - .03, .044, Q[1] + .115, Q[2] - .005, .026, .007), .015);
  return d;
}
function headSdf(x, y, z) {
  let d = headOnly(x, y, z);
  d = smin(d, rcone(x, y, z, 0, 0, 0, 0, Q[1] - .03, Q[2] - .045, .085, .052), .05);       // the neck, crest to the poll
  d = smin(d, rcone(x, y, z, 0, -.03, .08, 0, T[1], T[2], .07, .04), .05);               // its underside, to the throat
  d = smin(d, ell(x, y, z, 0, .01, .0, .07, .1, .085), .06);                             // deep at its base (inside the body's neck root, so it rises out of it)
  return d;
}
export const EYES = [[-.05, .0, 0], [.05, .0, 0]].map(([x]) => { const p = at(.072, -.014); return [x * 1.0, p[1], p[2]]; });
// the mane along the neck's crest (dark), in the hhead space
function maneSdf(x, y, z) {
  const xs = x * 1.3;   // (a flat crest, still thicker than the grid's cell so it shows no holes)
  let d = rcone(xs, y, z, 0, .095, -.025, 0, Q[1] + .035, Q[2] - .06, .032, .024);   // (from just above the pivot, so a lowered neck keeps it on its crest)   // (along the crest, standing proud of the neck)
  return d;
}
// a leg below its pivot (y 0 at the body, -.48 at the ground); hind legs bend back at the hock
function legSdf(hind) {
  return (x, y, z) => {
    let d;
    if (hind) {
      d = rcone(x, y, z, 0, .03, .01, 0, -.19, -.05, .052, .032);            // gaskin
      d = smin(d, ell(x, y, z, 0, -.19, -.055, .028, .035, .035), .02);       // hock
      d = smin(d, rcone(x, y, z, 0, -.19, -.05, 0, -.4, -.01, .024, .02), .02);   // cannon
    } else {
      d = rcone(x, y, z, 0, .03, 0, 0, -.2, .005, .048, .03);                 // forearm
      d = smin(d, ell(x, y, z, 0, -.2, .008, .03, .033, .032), .02);          // knee
      d = smin(d, rcone(x, y, z, 0, -.2, .005, 0, -.4, .0, .024, .02), .02);  // cannon
    }
    d = smin(d, ell(x, y, z, 0, -.405, .005, .026, .027, .03), .015);          // fetlock
    d = smin(d, rcone(x, y, z, 0, -.41, .005, 0, -.445, .022, .019, .02), .012);   // pastern
    return d;
  };
}
// a hoof (dark), flat on the ground
function hoofSdf(x, y, z) {
  const d = rcone(x, y, z, 0, -.44, .02, 0, -.47, .028, .024, .031);
  return Math.max(d, -.48 - y);
}
// the tail off the croup (dark), in the hbody space
function hairSdf(x, y, z) {
  let d = rcone(x, y, z, 0, .74, -.44, 0, .6, -.53, .035, .045);              // the tail's dock
  d = smin(d, rcone(x, y, z, 0, .6, -.53, 0, .3, -.52, .045, .025), .03);     // its hair, hanging
  return d;
}

let PARTS = null;
function parts() {
  if (!PARTS) {
    const fin = (g) => { g.computeBoundingBox(); g.computeBoundingSphere(); return g; };
    PARTS = {
      body: fin(mesh(bodySdf, [-.22, .36, -.58], [.22, 1.08, .64], .036)),
      head: fin(mesh(headSdf, [-.13, -.15, -.17], [.13, .45, .56], .018)),
      mane: fin(mesh(maneSdf, [-.05, -.02, -.16], [.06, .38, .34], .014)),
      fore: fin(mesh(legSdf(false), [-.07, -.47, -.06], [.07, .1, .07], .022)),
      hind: fin(mesh(legSdf(true), [-.08, -.47, -.11], [.08, .1, .07], .022)),
      hoof: fin(mesh(hoofSdf, [-.05, -.49, -.03], [.05, -.42, .08], .02)),
      hair: fin(mesh(hairSdf, [-.08, .24, -.62], [.08, .82, -.38], .024)),
    };
  }
  return PARTS;
}
const EYE_GEO = new THREE.SphereGeometry(.015, 10, 8), EYE_M = new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: .25, metalness: 0 });
const put = (p, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
// a sculpted horse under g with makeHorse's pivots in P (P.hbody, P.hhead, P.hl), scaled by sc; m the coat, dk the
// mane and tail, hoof the hooves (the game's own materials, so the fog of war and the damage tint reach them)
export function makeHorseSculpt(g, m, dk, hoof, P, sc) {
  const S = parts();
  P.hbody = new THREE.Group(); g.add(P.hbody);
  put(P.hbody, S.body, m, 0, 0, 0);
  put(P.hbody, S.hair, dk, 0, 0, 0);
  P.hhead = new THREE.Group(); P.hhead.position.set(0, .74, .34); P.hbody.add(P.hhead);
  put(P.hhead, S.head, m, 0, 0, 0); put(P.hhead, S.mane, dk, 0, 0, 0);
  for (const e of EYES) { const o = put(P.hhead, EYE_GEO, EYE_M, e[0], e[1], e[2]); o.castShadow = false; }
  P.graze = 1.15;   // (herdAnim: the whole neck comes down, not just the head)
  P.hl = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Group(); l.position.set((i & 1 ? 1 : -1) * .1, .48, (i & 2 ? -1 : 1) * .3); P.hbody.add(l);
    put(l, i & 2 ? S.hind : S.fore, m, 0, 0, 0); put(l, S.hoof, hoof, 0, 0, 0);
    P.hl.push(l);
  }
  if (sc) P.hbody.scale.setScalar(sc);
}
