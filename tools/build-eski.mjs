// Ötüken - the game for old browsers (owner 2026-12-24: it has to open on a Windows XP computer without a graphics card): one classic script
// and one stylesheet inside it, eski/oyun.js, made from the same sources. index.html loads it only where the game's own modules cannot run.
//   node tools/build-eski.mjs <a node_modules folder with esbuild and postcss> <a folder with three 0.160: build/, examples/jsm/>
// Run it again after every change under src/ or in style.css (test/eski-test.mjs tells when it is out of date).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { pathToFileURL, fileURLToPath } from 'node:url';
import { oldCss, targets } from './eski/css.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), [MOD, THREE] = process.argv.slice(2); if (!THREE) { console.log('node tools/build-eski.mjs <node_modules> <three 0.160>'); process.exit(1); }
const esbuild = (await import(pathToFileURL(path.join(MOD, 'esbuild/lib/main.js')).href)).default, postcss = (await import(pathToFileURL(path.join(MOD, 'postcss/lib/postcss.mjs')).href)).default;
const SHEETS = ['style.css', 'src/ui/theme3.css', 'src/ui/menu3.css', 'src/ui/brand.css', 'src/ui/kut.css', 'src/ui/oyma.css', 'src/ui/altbar.css', 'src/ui/cerceve.css', 'src/ui/istatistik.css', 'src/ui/karsilama.css', 'src/ui/profil.css', 'src/ui/dm-ui.css'];
const HAS = []; let css = '*,*::before,*::after{--iz:0;--izc:;--izr:;--izf:;--izgc:;--izgr:;--izrg:0;--izcg:0;--izai:;--izji:;--izas:;--izjs:;--ar:none}\n'.replace(/:;/g, ': ;');
for (const f of SHEETS) css += oldCss(postcss, fs.readFileSync(path.join(ROOT, f), 'utf8'), HAS, path.dirname(f) === '.' ? '' : path.dirname(f) + '/');
const [GRID, RATIO] = targets(postcss, css);
css += fs.readFileSync(path.join(ROOT, 'tools/eski/eski.css'), 'utf8');
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const plugin = { name: 'eski', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(THREE, 'build/three.module.min.js') }));
  b.onResolve({ filter: /meshopt_decoder/ }, () => ({ path: path.join(ROOT, 'tools/eski/meshopt.js') }));
  b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(THREE, 'examples/jsm', a.path.slice(13)) }));
  b.onResolve({ filter: /^eski:css$/ }, () => ({ path: 'css', namespace: 'eski' }));
  b.onLoad({ filter: /.*/, namespace: 'eski' }, () => ({ contents: `export const CSS_TEXT=${JSON.stringify(css)},GRID=${JSON.stringify(GRID.join(','))},RATIO=${JSON.stringify(RATIO.join(','))},HAS=${JSON.stringify(HAS.map((h) => [h.a, h.b]))};` }));
  b.onLoad({ filter: /[\\/]src[\\/].*\.js$/ }, (a) => {
    const r = rel(a.path); let s = fs.readFileSync(a.path, 'utf8');
    if (r === 'src/i18n.js') {   // no top-level await: the English texts come along
      const n = ['en-ui', 'en-data', 'en-sim', 'en-misc', 'en-new'], i = s.indexOf('const EN = '), e = s.indexOf(': {};', i); if (i < 0 || e < 0) throw new Error('i18n.js changed');
      s = n.map((x, k) => `import E${k} from './i18n/${x}.js';`).join('\n') + '\n' + s.slice(0, i) + 'const EN = LANG === \'en\' ? Object.assign({}, ' + n.map((x, k) => 'E' + k).join(', ') + ') ' + s.slice(e);
    }
    if (r === 'src/ui/map-preview.js') s = s.replace("new Worker(blob, { type: 'module' })", "new Worker('eski/harita.js')");
    s = s.replace(/\\p\{L\}\\p\{N\}/g, '0-9A-Za-z\\u00aa-\\u02af\\u0370-\\u1fff').replace(/\/\\p\{L\}\/u/g, '/[A-Za-z\\u00aa-\\u02af\\u0370-\\u1fff]/').replace(/(\\u1fff\]\+)\/u/g, '$1/').replace(/import\.meta\.url/g, `new URL('${r}', document.baseURI).href`);
    return { contents: s, loader: 'js', resolveDir: path.dirname(a.path) };
  });
} };
const opt = { bundle: true, format: 'iife', target: 'chrome49', supported: { destructuring: true, 'for-of': true, generator: true, 'default-argument': true, 'rest-argument': true, 'array-spread': true, 'const-and-let': true, class: true, 'dynamic-import': false }, minify: process.env.UZUN ? false : true, legalComments: 'inline', plugins: [plugin], logLevel: 'error', charset: 'utf8', absWorkingDir: ROOT };
fs.mkdirSync(path.join(ROOT, 'eski'), { recursive: true });
// (the missing pieces of the browser first: esbuild's own helpers use them already)
const yama = (await esbuild.transform(fs.readFileSync(path.join(ROOT, 'tools/eski/yama.js'), 'utf8'), { minify: process.env.UZUN ? false : true, target: 'es2015' })).code;
await esbuild.build({ ...opt, entryPoints: ['tools/eski/giris.js'], outfile: 'eski/oyun.js', allowOverwrite: true, banner: { js: yama } });
await esbuild.build({ ...opt, entryPoints: ['src/ui/map-preview-worker.js'], outfile: 'eski/harita.js', allowOverwrite: true, banner: { js: 'var window=self,document={baseURI:self.location.href};Object.getOwnPropertyDescriptors||(Object.getOwnPropertyDescriptors=function(o){var r={};Reflect.ownKeys(o).forEach(function(k){r[k]=Object.getOwnPropertyDescriptor(o,k)});return r});Object.entries||(Object.entries=function(o){return Object.keys(o).map(function(k){return[k,o[k]]})});Object.values||(Object.values=function(o){return Object.keys(o).map(function(k){return o[k]})});' } });
// the sources this was made from
const H = crypto.createHash('sha256'), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((f) => { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else H.update(rel(p)).update(fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n')); });
walk(path.join(ROOT, 'src')); walk(path.join(ROOT, 'tools/eski')); H.update(fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8').replace(/\r\n/g, '\n'));
fs.writeFileSync(path.join(ROOT, 'eski/kaynak.txt'), H.digest('hex') + '\n'); console.log('eski/oyun.js', (fs.statSync(path.join(ROOT, 'eski/oyun.js')).size / 1e6).toFixed(2) + ' MB', 'css', (css.length / 1e3 | 0) + ' KB', 'has', HAS.length, 'grid', GRID.length);
