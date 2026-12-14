// Aevum - the age looks of the buildings are only a look (owner 2026-12-14: "oynanışa etki etmesin, buga girmesin").
// Runs IN THE BROWSER (three.js is not in node): open http://localhost:5173/?test, paste this file into the console
// (or run it through a browser tool) and read the result.
// For every building type and age it builds the procedural model and checks:
//   - it builds without an error and has no NaN vertex
//   - it stays inside its own footprint (size x size tiles, a small tolerance): a look that spills over the edge would
//     overlap the next building and the units walking by it
//   - its height stays near the recorded height (building-looks-baseline.json): the click box of a building is
//     .6 x its model height, so a much taller model would take clicks meant for units behind it
// The sim never reads a model (game.js has no render import), so the game itself cannot change; determinism-test and
// sim-smoke check that side.
// BASELINE = null: returns the current [height, reach] of every model to record as the baseline instead.
// To check: first run `var BUILDING_LOOKS_BASELINE = <the contents of building-looks-baseline.json>;` in the console.
// (A model may not reach past its footprint, or past the reach it had in the baseline where that was already more.)
(async (BASELINE) => {
  const { makeBuildingModel } = await import('/src/render/entities.js');
  const { BUILDINGS } = await import('/src/data.js');
  const THREE = await import('three');
  const SKIP = new Set(['farm', 'pasture', 'wall', 'gate', 'rail', 'station', 'dock']);   // plots, joined pieces, sea
  const TOL = .12, HMIN = .8, HMAX = 1.15;
  const out = { fail: [], heights: {}, n: 0 };
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const type of Object.keys(BUILDINGS)) {
    if (SKIP.has(type)) continue;
    const size = BUILDINGS[type].baseSize || BUILDINGS[type].size || 2;   // (models are drawn at baseSize, then scaled up)
    for (let era = 0; era <= 4; era++) {
      const key = type + '|' + era;
      let root, warned = null;
      // (a builder that throws is caught inside makeBuilding, which warns and draws a plain box instead)
      const warn = console.warn; console.warn = (...a) => { if (String(a[0]).includes('building model failed')) warned = String(a[a.length - 1]); else warn(...a); };
      try { root = makeBuildingModel(type, size, era, 0x3366cc, 0, 1, true); }
      catch (err) { out.fail.push(key + ': throws ' + err.message); continue; }
      finally { console.warn = warn; }
      if (warned) out.fail.push(key + ': its builder failed: ' + warned);
      out.n++;
      box.makeEmpty();
      let nan = false;
      root.updateMatrixWorld(true);
      for (const part of [root.children[1], root.children[2]]) {   // body, roof (not the pad under ground, not the scaffold)
        part.traverse((o) => {
          if (!o.isMesh || !o.geometry) return;
          const p = o.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
            if (!Number.isFinite(v.x + v.y + v.z)) { nan = true; continue; }
            box.expandByPoint(v);
          }
        });
      }
      if (nan) out.fail.push(key + ': NaN vertex');
      if (box.isEmpty()) { out.fail.push(key + ': empty model (it fell back or failed)'); continue; }
      // (some models already reached a little past their footprint, a tuğ's pennant, a tower's legs: those keep the reach
      //  they had, recorded in the baseline; nothing may reach further than max(footprint, its old reach))
      const h = +box.max.y.toFixed(2), ext = +Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z).toFixed(2);
      out.heights[key] = [h, ext];
      const b = BASELINE && BASELINE[key];
      if (BASELINE && !b) out.fail.push(key + ': not in the baseline');
      if (!b) continue;
      const half = Math.max(size / 2, b[1]) + TOL;
      if (ext > half) out.fail.push(key + ': reaches ' + ext + ' from its middle, its ' + size + 'x' + size + ' footprint ' + size / 2 + (b[1] > size / 2 ? ' (it reached ' + b[1] + ' before)' : ''));
      if (h < b[0] * HMIN || h > b[0] * HMAX) out.fail.push(key + ': height ' + h + ' vs ' + b[0] + ' before (allowed ' + (b[0] * HMIN).toFixed(2) + '..' + (b[0] * HMAX).toFixed(2) + ')');
    }
  }
  return { checked: out.n, failed: out.fail.length, fail: out.fail, heights: BASELINE ? undefined : out.heights };
})(typeof BUILDING_LOOKS_BASELINE === 'undefined' ? null : BUILDING_LOOKS_BASELINE);
