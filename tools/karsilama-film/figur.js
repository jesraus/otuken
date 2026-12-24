// Ötüken - how the figures of the welcome scene stand and move (tools/karsilama-film/sahne.js). Places are in the models' own
// measure (2 high, y up, z forward, x to their left), as read off the grid pictures of tools/make-welcome.py look; the bones
// are in tools/make-welcome.json.
const { sin, cos, max, PI } = Math, TAU = 2 * PI;
// a value over one leap: [moment 0..1, value] ... , smooth between them and round the end
const over = (keys) => (p) => { p = p / TAU % 1; let i = keys.length - 1; while (i > 0 && keys[i][0] > p) i--; const a = keys[i], b = keys[(i + 1) % keys.length], t1 = i === keys.length - 1 ? b[0] + 1 : b[0], k = (p - a[0]) / (t1 - a[0]), s = k * k * (3 - 2 * k); return a[1] + (b[1] - a[1]) * s; };
// the model stands at the top of the leap (0): forelegs gathered in front, hind legs stretched behind. The forelegs reach out,
// strike and sweep back; the hind legs swing under the belly, strike and push off again. [upper, middle, foot], in radians
const FORE = [over([[0, 0], [.14, -.10], [.30, .42], [.56, 1.28], [.72, .95], [.88, .18]]), over([[0, 0], [.16, -.85], [.30, -1.02], [.54, -.95], [.70, .10], [.86, .22]]), over([[0, 0], [.20, -.25], [.34, -.30], [.52, .25], [.64, .75], [.84, .35]])];
const HIND = [over([[0, 0], [.14, -.28], [.40, -1.18], [.54, -1.22], [.70, -.72], [.90, -.08]]), over([[0, 0], [.14, -.35], [.32, -.75], [.52, -.20], [.70, -.08], [.90, 0]]), over([[0, 0], [.16, .45], [.36, .55], [.54, -.10], [.80, -.15]])];
const LEGS = [['fr', FORE, 0], ['fl', FORE, -.13], ['hr', HIND, .02], ['hl', HIND, -.10]];

export const FIGURES = {
  // ---------- the chained giant: 30 m of him, kneeling between his pillars
  giantH: 30, giantTurn: -.16, eye: [0, 1.219, .506, .060], headAt: { x: 0, y: 1.08, z: .26 },
  giant(b, { T, br, tug, pull, x, y, pose }) {
    const j = pull * sin(T * 31) * .012;
    pose(b.spine, -.012 * br + .085 * tug, .03 * x, j); pose(b.chest, -.035 * br + .05 * tug, .05 * x, -j); b.chest.scale.set(1 + .018 * br, 1, 1 + .045 * br);
    pose(b.head, .16 * y + .03 * br - .10 * tug - .16 * pull, .42 * x + pull * sin(T * 11) * .10, .05 * sin(T * .6) + pull * sin(T * 13) * .04);
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1, w = tug * (1 + .12 * sin(T * 23 + k)); pose(b['arm' + s], .05 * w, 0, k * (-.075 * w - .012 * br)); pose(b['fore' + s], .07 * w, 0, k * (-.06 * w)); }
  },

  // ---------- the rider
  // Ground clearance of this skin sampled at 32 stride phases, in metres.
  // Smooth the four changes of supporting hoof and leave a short airborne phase.
  lift: over([.10,.05,.02,.115,.16,.207,.18,.16,.16,.17,.20,.18,.23,.24,.22,.15].map((y,i)=>[i/16,y])),
  hoof: .34, riderScale: 1.36, riderY: -.02, boneAt: { lance: { x: -.18, y: 1.30, z: .08 } },
  flag: { bone: 'lance', at: [-.275, 1.90, .372], s: .97 },
  rider(b, { T, p, dash, pose, rest }) {
    const c = (o) => cos(p - TAU * o), nose = .062 * c(.47);
    pose(b.body, nose, .012 * sin(T * .7), .012 * c(.2)); rest(b.body, .062 * c(.06), .02 * c(.3));
    for (const [n, K, o] of LEGS) { const q = p + TAU * (o + 2); pose(b[n + 1], K[0](q) - nose * .6); pose(b[n + 2], K[1](q)); pose(b[n + 3], K[2](q)); }
    pose(b.neck, -.6 * nose + .075 * c(.52) - .05 * dash, .02 * sin(T * .9)); pose(b.head, .06 * c(.62) + .05 * dash, .05 * sin(T * .53));
    pose(b.tail1, .10 * c(.28) + .05 * sin(T * 2.1), .07 * sin(T * 1.7)); pose(b.tail2, .15 * c(.46) + .05 * sin(T * 2.9 + 1), .10 * sin(T * 1.9 + 1)); pose(b.tail3, .20 * c(.64), .14 * sin(T * 2.2 + 2));
    pose(b.torso, -.75 * nose + .035 * c(.24) + .10 * dash, .03 * sin(T * .8), -.01 * c(.2)); pose(b.skull, .4 * -nose + .03 * c(.4) - .06 * dash, .10 * sin(T * .41) + .05);
    pose(b.hair1, .16 * c(.30) + .06 * sin(T * 4.3), .06 * sin(T * 3.1)); pose(b.hair2, .24 * c(.48) + .08 * sin(T * 5.1 + 1), .10 * sin(T * 3.7 + 1)); pose(b.plume, .14 * c(.36), .12 * sin(T * 3.3));
    pose(b.lance, .035 * c(.35) + .03 * nose - .10 * dash, 0, .015 * sin(T * 1.1)); rest(b.lance, .012 * c(.2) + .05 * dash, .03 * dash); pose(b.tuft, .22 * c(.42) + .10 * sin(T * 4.7), .22 * sin(T * 3.9));
  },
  // ---------- the balbals: where the word is carved (on the skirt, under the sabre)
  stoneS: 1.14, carve: { x0: -.345, y0: .075, w: .70, h: .35, mid: .25 },
};
