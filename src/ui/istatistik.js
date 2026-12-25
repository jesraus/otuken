// Ötüken - unified in-match Statistics and Game Over screen.
// A header with the result and the clock, the match in a line of words, one table of numbers, the buttons.
// Updates only when underlying stats change while open (no per-frame rebuild).
import { PLAYER_COLORS } from '../data.js';
import { CIVS } from '../sim/kut.js';
import { ico, demir, RES_ICONS } from '../icons.js';
import { tr } from '../i18n.js';
import { civFlag } from './kut-ui.js';

const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (s) => { s = Math.max(0, Math.floor(s || 0)); const m = Math.floor(s / 60); return (m < 10 ? '0' : '') + m + ':' + ((s % 60) < 10 ? '0' : '') + (s % 60); };
const fmtNum = (n) => Math.floor(n || 0).toLocaleString('tr-TR');
const fmtCompact = (n) => {
  const v = Math.floor(n || 0);
  if (v >= 1000000) return (v / 1000000).toFixed(1) + 'M';
  if (v >= 100000) return Math.round(v / 1000) + 'k';
  return v.toLocaleString('tr-TR');
};

const RES_NAME_KEY = { food: 'Yiyecek', wood: 'Odun', stone: 'Taş', gold: 'Altın', bor: 'Bor' };
const RES_LIST = ['food', 'wood', 'stone', 'gold', 'bor'];

function buildSections() {
  return [
    {
      id: 'mil',
      title: tr('Ordu'),
      icon: demir('swords', 'gi ist-sec-ico'),
      rows: [
        { key: 'armyNow', label: tr('Ordu (şu an)'), val: (p, now) => now.army[p.id] || 0 },
        { key: 'trained', label: tr('Eğitilen Birim'), val: (p) => p.stats?.unitsTrained || 0 },
        { key: 'lost', label: tr('Kaybedilen Birim'), val: (p) => p.stats?.unitsLost || 0 },
        { key: 'kills', label: tr('Öldürülen Düşman'), val: (p) => p.stats?.kills || 0 },
      ],
    },
    {
      id: 'eco',
      title: tr('Ekonomi'),
      icon: ico('c-eco', 'ist-sec-ico'),
      rows: [
        { key: 'vilNow', label: tr('Köylü (şu an)'), val: (p, now) => now.vil[p.id] || 0 },
        ...RES_LIST.map((r) => ({
          key: 'g_' + r,
          icon: RES_ICONS[r],
          label: tr('Toplanan {0}', tr(RES_NAME_KEY[r])),
          val: (p) => Math.floor(p.stats?.gathered?.[r] || 0),
        })),
      ],
    },
    {
      id: 'bld',
      title: tr('Yapı ve bilim'),
      icon: demir('fort', 'gi ist-sec-ico'),
      rows: [
        { key: 'built', label: tr('İnşa Edilen Bina'), val: (p) => p.stats?.buildingsBuilt || 0 },
        { key: 'razed', label: tr('Yıkılan Düşman Binası'), val: (p) => p.stats?.razed || 0 },
        { key: 'blost', label: tr('Kaybedilen Bina'), val: (p) => p.stats?.buildingsLost || 0 },
        { key: 'techs', label: tr('Araştırma'), val: (p) => (typeof p.stats?.techs === 'number' ? p.stats.techs : p.techs?.size || 0) },
      ],
    },
  ];
}

function collectSnapshot(ui, showAll) {
  const g = ui.game;
  const me = ui._me();
  const ps = ui._statsPlayers(showAll);
  const now = ui._armyNow();
  const players = ps.map((p) => {
    const score = ui._score(p);
    const name = p.id === me ? tr('Sen') : g?.mp ? ui._pname(p.id) : tr('Rakip ') + p.id;
    const team = g?.mp ? ui._teamOf(p.id) : null;
    const civName = CIVS[p.civ]?.name ? tr(CIVS[p.civ].name) : '';
    const ageNm = ui._ageNm(p.age, p.civ) || String((p.age | 0) + 1);
    const color = hex(PLAYER_COLORS[p.id] ?? 0xffffff);
    return { p, id: p.id, name, team, civ: p.civ, civName, age: p.age | 0, ageNm, score, color, isMe: p.id === me, defeated: !!p.defeated };
  });
  let maxScore = -1;
  for (const pl of players) if (pl.score > maxScore) maxScore = pl.score;
  const leadScore = maxScore > 0 ? maxScore : -1;
  for (const pl of players) pl.leader = leadScore > 0 && pl.score === leadScore;
  const sections = buildSections();
  const matrix = sections.map((sec) => ({
    ...sec,
    rows: sec.rows.map((r) => {
      const vals = players.map((pl) => r.val(pl.p, now) || 0);
      let max = 0, sum = 0;
      for (const v of vals) { if (v > max) max = v; sum += v; }
      return { ...r, vals, max, sum, zero: max === 0 };
    }),
  }));
  const secT = Math.floor(g.time || 0);
  const sig = secT + '#' + (g.history?.length || 0) + '#' + players.map((pl) => `${pl.id}:${pl.score}:${pl.age}:${pl.defeated ? 1 : 0}`).join('|')
    + '#' + matrix.map((s) => s.rows.map((r) => r.vals.join(',')).join(';')).join('/');
  return { time: g.time || 0, secT, players, sections: matrix, sig };
}

// (owner 2026-12-25: "sıkıntılar bot sayısını arttırınca oluyor, grafiğe gerek yok, yazılı bir şekilde ver") one table for two to
// eight players: a column each, the best of every row in gold, and the match in one line of words above it.
function summaryHtml(snap) {
  const top = (key) => { for (const s of snap.sections) for (const r of s.rows) if (r.key === key && r.max > 0) return [snap.players[r.vals.indexOf(r.max)], r.max]; return null; };
  const all = snap.players.map((pl) => RES_LIST.reduce((n, r) => n + (pl.p.stats?.gathered?.[r] || 0), 0)), most = Math.max(0, ...all);
  const lead = snap.players.find((pl) => pl.leader), out = [], say = (label, pl, v) => out.push(`<span>${esc(label)}: <b style="--pc:${pl.color}">${esc(pl.name)}</b> (${fmtNum(v)})</span>`);
  if (lead) say(tr('En yüksek puan'), lead, lead.score);
  const a = top('armyNow'), k = top('kills'); if (a) say(tr('En büyük ordu'), a[0], a[1]);
  if (most > 0) say(tr('En çok kaynak toplayan'), snap.players[all.indexOf(most)], most);
  if (k) say(tr('En çok düşman yenen'), k[0], k[1]);
  return out.join('');
}
function tableHtml(snap) {
  const ps = snap.players, cell = (v, best, i, dim) => `<td class="${best ? 'top' : ''}${dim ? ' z' : ''}${ps[i].isMe ? ' me' : ''}" title="${fmtNum(v)}">${fmtCompact(v)}</td>`;
  let h = `<table class="ist-t n${ps.length}"><thead><tr><th class="l">${esc(tr('Oyuncu'))}</th>`;
  for (const pl of ps) h += `<th class="${pl.isMe ? 'me' : ''}${pl.defeated ? ' dead' : ''}" style="--pc:${pl.color}" title="${esc([pl.name, pl.civName, pl.ageNm, pl.defeated ? tr('Yenildi') : ''].filter(Boolean).join(' · '))}">`
    + `<span class="f">${civFlag(pl.civ, PLAYER_COLORS[pl.id] ?? 0xffffff)}</span><b>${esc(pl.name)}</b>${pl.team != null ? `<small>T${pl.team}</small>` : ''}</th>`;
  h += `</tr></thead><tbody><tr class="s"><td class="l">${esc(tr('Skor'))}</td>${ps.map((pl, i) => cell(pl.score, pl.leader && ps.length > 1, i)).join('')}</tr>`;
  h += `<tr><td class="l">${esc(tr('Çağ'))}</td>${ps.map((pl) => `<td class="w${pl.isMe ? ' me' : ''}">${esc(pl.defeated ? tr('Yenildi') : pl.ageNm.replace(/ (Çağı|Age)$/, ''))}</td>`).join('')}</tr>`;
  for (const sec of snap.sections) {
    h += `<tr class="h"><td class="l" colspan="${ps.length + 1}">${sec.icon}${esc(sec.title)}</td></tr>`;
    for (const r of sec.rows) h += `<tr><td class="l">${r.icon ? `<span class="ico">${r.icon}</span>` : ''}${esc(r.label)}</td>${r.vals.map((v, i) => cell(v, r.max > 0 && v === r.max && r.vals.some((x) => x < v) && r.key !== 'lost' && r.key !== 'blost', i, !v)).join('')}</tr>`;
  }
  return h + '</tbody></table>';
}

// Legacy HTML helper kept for _statsTable(showAll) compatibility
export function buildStatsTableHtml(ui, showAll) { return tableHtml(collectSnapshot(ui, showAll)); }

function createScreen(ui, opts) {
  const { showAll, titleHtml, subHtml, locked, actions, kind } = opts;
  const snap = collectSnapshot(ui, showAll);

  const m = document.createElement('div');
  m.className = `modal panel ist-modal ist-${kind}`;
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');

  // Header
  const head = document.createElement('div');
  head.className = 'ist-head';
  const headText = document.createElement('div');
  headText.className = 'ist-head-main';
  headText.innerHTML = `${titleHtml}<div class="ist-sub">${subHtml(snap.time)}</div>`;
  const clockEl = document.createElement('div');
  clockEl.className = 'ist-clock';
  clockEl.innerHTML = `${demir('hour', 'gi')}<span>${fmtTime(snap.time)}</span>`;
  head.append(headText, clockEl);
  if (!locked) {
    const xBtn = document.createElement('button');
    xBtn.type = 'button';
    xBtn.className = 'ist-x';
    xBtn.setAttribute('aria-label', tr('Kapat'));
    xBtn.textContent = '×';
    xBtn.onclick = () => { ui._click(); ui._closeModal(); };
    head.append(xBtn);
  }

  // Scrollable body
  const body = document.createElement('div');
  body.className = 'ist-body';

  const fill = (x) => { m.style.setProperty('--ist-w', Math.max(700, 260 + x.players.length * 150) + 'px'); body.innerHTML = `<div class="ist-sum">${summaryHtml(x)}</div>${tableHtml(x)}`; };
  fill(snap);

  // Pinned footer
  const foot = document.createElement('div');
  foot.className = 'm-btns ist-foot';
  for (const act of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mbtn small' + (act.cls ? ' ' + act.cls : '');
    b.textContent = act.label;
    b.onclick = () => { ui._click(); act.onClick(b); };
    foot.append(b);
  }

  m.append(head, body, foot);

  // Signature-guarded live refresh (in-match only; never rebuilds unless values changed)
  if (!showAll && ui.game && !ui.game.over) {
    let lastSig = snap.sig;
    const gameRef = ui.game;
    const timer = setInterval(() => {
      if (!m.isConnected || ui.modalEl.classList.contains('hidden') || ui.game !== gameRef) {
        clearInterval(timer);
        return;
      }
      const next = collectSnapshot(ui, false);
      if (next.sig === lastSig) return;
      lastSig = next.sig;
      const cSpan = clockEl.querySelector('span');
      if (cSpan) cSpan.textContent = fmtTime(next.time);
      const subEl = headText.querySelector('.ist-sub');
      if (subEl) subEl.innerHTML = subHtml(next.time);
      const y = body.scrollTop, x = body.scrollLeft; fill(next); body.scrollTop = y; body.scrollLeft = x;
    }, 500);
  }

  return m;
}

export function mountStatsModal(ui) {
  if (!ui.game) return;
  ui.modalLocked = false;
  ui.techTiles = null;
  ui.modalEl.innerHTML = '';
  const m = createScreen(ui, {
    kind: 'stats',
    showAll: false,
    locked: false,
    titleHtml: `<h2>${esc(tr('İstatistikler'))}</h2>`,
    subHtml: (t) => esc(tr('Süre: {0} · Rakipler yalnızca keşfedildiğinde listelenir', fmtTime(t))),
    actions: [{ label: tr('Kapat'), cls: '', onClick: () => ui._closeModal() }],
  });
  ui.modalEl.append(m);
  ui.modalEl.classList.remove('hidden');
}

export function mountGameOverModal(ui, won, actions) {
  const g = ui.game;
  const isSpec = !!(g.players && g.players[ui._me()] && g.players[ui._me()].spectator);
  const wt = g.mp ? ui._winTeam() : null;
  const wtxt = wt != null ? tr('Takım {0} kazandı! ', wt) : '';
  const titleHtml = isSpec
    ? `<h1 class="win">${esc(tr('MAÇ BİTTİ'))}</h1>`
    : `<h1 class="${won ? 'win' : 'lose'}">${esc(won ? tr('ZAFER') : tr('YENİLGİ'))}</h1>`;
  const subHtml = (t) => isSpec
    ? esc(`${wtxt}${tr('Süre: {0}', fmtTime(t))}`)
    : esc(`${wtxt}${won ? (g.mp ? tr('Takımın tüm rakipleri alt etti.') : tr('Tüm rakiplerini alt ettin. Uygarlığın çağlara damga vurdu.')) : tr('Uygarlığın tarihe karıştı.')} · ${tr('Süre: {0}', fmtTime(t))}`);

  const m = createScreen(ui, {
    kind: isSpec ? 'spec' : (won ? 'win' : 'lose'),
    showAll: true,
    locked: true,
    titleHtml,
    subHtml,
    actions,
  });
  ui.modalEl.append(m);
  ui.modalEl.classList.remove('hidden');
}
