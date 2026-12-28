import type { Game, GameEvent, GameView, LevelData, Stage, UI, UpgradeId } from '../contracts';
import { CROSSERS, WILD, type Wild } from '../contracts';
import { effectText, factText, findText, getLang, noteText, onLang, say, setLang, storyText, t, upgradeText, zoneText, type Key, type Lang } from '../i18n';
import { heightAt } from '../levels';
import { TOUR } from '../render';
import { ICONS } from './icons';
import './style.css';

const PREFS = 'trash-mountain.prefs';

type Prefs = { quality: 'low' | 'high'; sfx: number; music: number };
function loadPrefs(): Prefs {
  // Phones start on the light setting; the menu can raise it.
  const base: Prefs = { quality: matchMedia('(hover: none) and (pointer: coarse)').matches ? 'low' : 'high', sfx: 0.8, music: 0.5 };
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS) ?? '{}');
    const unit = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
    return { quality: raw.quality === 'low' || raw.quality === 'high' ? raw.quality : base.quality, sfx: unit(raw.sfx, base.sfx), music: unit(raw.music, base.music) };
  } catch { return base; }
}

// Five strata of the mountain, bottom to top, inside a 120 x 74 box.
const STRATA = ['M2 72 14 57Q36 52 60 56T107 57L118 72Z', 'M15 55 27 42Q46 37 62 41T96 42L106 55Q84 50 60 54T15 55Z', 'M28 40 38 29Q52 25 62 28T86 29L95 40Q78 36 62 39T28 40Z', 'M39 27 48 17Q56 14 63 16T76 17L85 27Q74 23 62 26T39 27Z', 'M49 15 58 4Q61 1 64 4L75 15Q68 12 62 14T49 15Z'];

export function createUI(root: HTMLElement, level: LevelData, game: Game, stage: Stage): UI {
  const prefs = loadPrefs();
  root.innerHTML = /* html */ `
  <div class="hud" data-el="hud">
    <section class="card place">
      <svg class="mount" viewBox="0 0 120 74" role="img" data-ta="mountain">
        <defs>${STRATA.map((_, i) => `<clipPath id="lv${i}"><rect data-clip="${i}" x="0" width="120" height="0"/></clipPath>`).join('')}</defs>
        ${STRATA.map((d, i) => `<path d="${d}" class="rock"/><path d="${d}" class="life" clip-path="url(#lv${i})"/><path d="${d}" class="now" data-now="${i}"/>`).join('')}
      </svg>
      <div class="place-text"><h2 data-el="zone"></h2><p data-el="zoneSub"></p>
        <div class="bar"><i data-el="zoneBar"></i><b data-el="gate"></b></div></div>
    </section>
    <div class="right">
      <div class="card money">${ICONS.coin}<span data-el="money">0</span></div>
      <button class="card icon album-btn" data-act="album" data-ta="museum">${ICONS.museum}<em data-el="albumNew" hidden></em></button>
      <button class="card icon" data-act="menu" data-ta="menu">${ICONS.menu}</button>
    </div>
    <section class="card load">
      <div class="load-head"><span data-t="hopper"></span><b data-el="cargo"></b></div>
      <div class="tank"><i data-el="tank"></i></div>
    </section>
    <button class="shop-btn" data-act="shop"><span class="shop-ico">${ICONS.bucket}</span><span data-t="upgrades"></span><kbd>U</kbd><em data-el="badge"></em></button>
    <div class="tip" data-el="tip"></div>
    <div class="arrow" data-el="arrow"><svg viewBox="0 0 40 40"><path d="M20 4 34 30 20 24 6 30Z"/></svg><span data-t="station"></span></div>
    <div class="dogmark" data-el="dogmark"><svg viewBox="0 0 40 40"><path d="M20 4 34 30 20 24 6 30Z"/></svg><span data-t="woof"></span></div>
    <div class="trail" data-el="trail"><span data-t="corridor"></span><i><b data-el="trailBar"></b></i><svg data-el="trailArrow" viewBox="0 0 40 40"><path d="M20 4 34 30 20 24 6 30Z"/></svg><em data-el="trailFar"></em></div>
    <div class="happening" data-el="happening"><b data-el="hapName"></b><span data-el="hapCount"></span></div>
    <div class="boss" data-el="boss"><b data-t="heap"></b><span>${'<i></i>'.repeat(15)}</span></div>
    <div class="arrow goal" data-el="goal"><svg viewBox="0 0 40 40"><path d="M20 4 34 30 20 24 6 30Z"/></svg><span data-el="goalName"></span></div>
    <div class="exhibit" data-el="exhibit"><h3 data-el="exName"></h3><p data-el="exStory"></p><p class="fact" data-el="exFact"></p></div>
    <div class="exhibit note" data-el="note"><img alt="" data-el="notePic"><div><h3 data-el="noteName"></h3><p data-el="noteText"></p></div></div>
    <div class="pops" data-el="pops"></div>
    <div class="banner" data-el="banner"><small></small><strong></strong><span></span></div>
  </div>

  <aside class="drawer" data-el="drawer" data-ta="upgrades">
    <header><h2 data-t="upgrades"></h2><button class="close" data-act="shop" data-ta="closeShop">✕</button></header>
    <div class="items">${game.upgrades.map((u) => /* html */ `
      <article data-up="${u.id}">
        <div class="ico">${ICONS[u.id]}</div>
        <div class="info"><h3><span class="name"></span><span class="pips">${'<i></i>'.repeat(u.maxLevel)}</span></h3><p class="blurb"></p><p class="fx"></p></div>
        <button class="buy" data-buy="${u.id}"></button>
      </article>`).join('')}</div>
  </aside>

  <aside class="drawer album" data-el="album" data-ta="museum">
    <header><h2 data-t="museum"></h2><span class="count" data-el="albumCount"></span><button class="close" data-act="album" data-ta="closeMuseum">✕</button></header>
    <div class="piece"><h3 data-el="pieceName"></h3><p data-el="pieceStory"></p><p class="fact" data-el="pieceFact"></p></div>
    <div class="shelf">${level.treasures.map((q) => `<button data-piece="${q.id}"><img alt="" draggable="false"></button>`).join('')}</div>
    <h3 class="row" data-t="wild"></h3>
    <div class="shelf wild">${WILD.map((w) => `<button data-wild="${w}"><img alt="" draggable="false"></button>`).join('')}</div>
  </aside>

  <div class="screen title" data-el="title">
    <div class="sign">
      <h1 data-t="title"></h1>
      <p data-t="pitch"></p>
      <div class="actions"><button class="primary" data-act="continue" data-t="resumeSave"></button><button data-act="new"></button></div>
    </div>
    <ul class="keys">
      <li><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><b data-t="keyDrive"></b></li><li><span><kbd>Q</kbd><kbd>E</kbd></span><b data-t="keyCab"></b></li>
      <li><span><kbd class="wide" data-t="space"></kbd></span><b data-t="keyDig"></b></li><li><span><kbd>F</kbd></span><b data-t="keyUnload"></b></li><li><span><kbd>U</kbd></span><b data-t="upgrades"></b></li><li><span><kbd>B</kbd></span><b data-t="museum"></b></li><li><span data-t="wheel"></span><b data-t="zoom"></b></li>
    </ul>
    <ul class="keys fingers"><li data-t="touchDrive"></li><li data-t="touchDig"></li><li data-t="touchZoom"></li></ul>
    <div class="seg langs"><button data-lang="zh" lang="zh-Hant">中文</button><button data-lang="en" lang="en">English</button></div>
  </div>

  <div class="toasts" data-el="toasts"></div>

  <div class="screen menu" data-el="menu">
    <div class="sheet">
      <h2 data-t="paused"></h2>
      <button class="primary" data-act="resume" data-t="back"></button>
      <button data-act="recover" data-t="tow"></button>
      <div class="set"><span data-t="quality"></span><div class="seg"><button data-q="high" data-t="high"></button><button data-q="low" data-t="low"></button></div></div>
      <div class="set"><span data-t="language"></span><div class="seg"><button data-lang="zh" lang="zh-Hant">中文</button><button data-lang="en" lang="en">English</button></div></div>
      <label class="set"><span data-t="sfx"></span><input type="range" min="0" max="1" step="0.05" data-vol="sfx"></label>
      <label class="set"><span data-t="music"></span><input type="range" min="0" max="1" step="0.05" data-vol="music"></label>
      <button data-act="title" data-t="toTitle"></button>
      <p class="note" data-t="saveNote"></p>
    </div>
  </div>

  <div class="tale" data-el="tale"><p data-el="taleText"></p><button data-act="skip" data-t="skip"></button></div>
  <div class="screen end" data-el="end">
    <figure class="past" data-el="past"><img alt="" draggable="false"><figcaption data-t="past"></figcaption></figure>
    <div class="sign">
      <h1 data-t="endTitle"></h1>
      <p data-el="endText"></p>
      <div class="actions"><button class="primary" data-act="resume" data-t="wander"></button><button data-act="title" data-t="toTitle"></button></div>
    </div>
  </div>`;

  const el = (name: string) => root.querySelector<HTMLElement>(`[data-el="${name}"]`)!;
  const E = Object.fromEntries(['hud', 'zone', 'zoneSub', 'zoneBar', 'gate', 'money', 'cargo', 'tank', 'badge', 'tip', 'arrow', 'pops', 'banner', 'toasts', 'drawer', 'title', 'menu', 'end', 'endText', 'albumNew', 'dogmark', 'happening', 'hapName', 'hapCount', 'exhibit', 'exName', 'exStory', 'exFact', 'note', 'notePic', 'noteName', 'noteText', 'album', 'albumCount', 'pieceName', 'pieceStory', 'pieceFact', 'trail', 'trailBar', 'trailArrow', 'trailFar', 'boss', 'goal', 'goalName', 'tale', 'taleText', 'past'].map((n) => [n, el(n)]));
  const newBtn = root.querySelector<HTMLButtonElement>('[data-act="new"]')!, contBtn = root.querySelector<HTMLButtonElement>('[data-act="continue"]')!;
  const clips = [...root.querySelectorAll<SVGRectElement>('[data-clip]')], nows = [...root.querySelectorAll<SVGPathElement>('[data-now]')];
  const articles = new Map(game.upgrades.map((u) => [u.id, root.querySelector<HTMLElement>(`[data-up="${u.id}"]`)!]));
  const boxes = STRATA.map((d) => { const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number); const ys = n.filter((_, i) => i % 2); return [Math.min(...ys), Math.max(...ys)]; });

  const pips = [...E.boss.querySelectorAll('i')];
  /** Seconds since the bell while the camera flies, or below 0. */
  let tale = -1, taleLine = -1;
  const hinted = new Set<number>();
  let fullIn = 0, shopOpen = false, confirmNew = false, shownMoney = game.view.money, phase = '', bannerTimer = 0, firstDig = false, firstDrive = false, tipKey = '';
  const text = (n: HTMLElement, v: string) => { if (n.textContent !== v) n.textContent = v; };
  /** Chinese may break anywhere, which splits words. Keep each word, with its punctuation, in one piece. A \u2060 in a text glues two words that the segmenter does not know as one. */
  const words = 'Segmenter' in Intl ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
  function prose(n: HTMLElement, v: string) {
    if (getLang() !== 'zh' || !words) { n.textContent = v; return; }
    const parts: string[] = [];
    for (const { segment } of words.segment(v)) {
      if (!segment.trim()) { parts.push(' '); continue; }
      const last = parts.at(-1);
      if (last !== undefined && (/^[，。、：？！」）]/.test(segment) || /[「（\u2060]$/.test(last))) parts[parts.length - 1] += segment; else parts.push(segment);
    }
    n.replaceChildren(...parts.map((w) => { if (w === ' ') return document.createTextNode(w); const s = document.createElement('span'); s.textContent = w; s.className = 'word'; return s; }));
  }
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

  function setPrefs(save = true) {
    stage.setQuality(prefs.quality);
    window.dispatchEvent(new CustomEvent('tm:volume', { detail: { sfx: prefs.sfx, music: prefs.music } }));
    root.querySelectorAll<HTMLElement>('[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === prefs.quality));
    root.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((i) => { i.value = String(prefs[i.dataset.vol as 'sfx' | 'music']); });
    if (save) try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* private mode: keep for this visit */ }
  }

  // The museum list. Pictures are drawn the first time it opens.
  const tiles = new Map(level.treasures.map((q) => [q.id, root.querySelector<HTMLButtonElement>(`[data-piece="${q.id}"]`)!]));
  const wildTiles = new Map(WILD.map((w) => [w, root.querySelector<HTMLButtonElement>(`[data-wild="${w}"]`)!]));
  /** Who has moved back so far. */
  const met = (w: Wild): boolean => { const v = game.view; return w === 'otter' ? v.otter.active : w === 'monkey' ? v.monkey.active : w === 'bees' ? v.bees.active : v.corridors.some((c) => c.open && CROSSERS[c.zone] === w); };
  /** The fact under a story, with its label. */
  const fact = (n: HTMLElement, v: string) => { n.hidden = !v; const p = document.createElement('span'); prose(p, v); const b = document.createElement('b'); b.textContent = t('fact'); n.replaceChildren(b, p); };
  let albumOpen = false, picked: number | Wild | null = null, fresh = 0, pictured = false, exhibitKey = '';
  function setAlbum(open: boolean) {
    albumOpen = open; E.album.classList.toggle('on', open); E.album.inert = !open; root.classList.toggle('browsing', open);
    if (!open) return;
    setShop(false); fresh = 0;
    draw();
    picked ??= game.view.treasuresFound.at(-1) ?? null;
    fillAlbum();
  }
  function draw() {
    if (pictured) return; pictured = true; const urls = stage.portraits();
    level.treasures.forEach((q, i) => { tiles.get(q.id)!.querySelector('img')!.src = urls[i]; }); WILD.forEach((w, i) => { wildTiles.get(w)!.querySelector('img')!.src = urls[level.treasures.length + i]; });
  }
  function fillAlbum() {
    const got = game.view.treasuresFound;
    text(E.albumCount, `${got.length} / ${level.treasures.length}`);
    for (const q of level.treasures) {
      const b = tiles.get(q.id)!, has = got.includes(q.id);
      b.classList.toggle('has', has); b.classList.toggle('on', picked === q.id); b.setAttribute('aria-label', has ? findText(q.kind) : t('unknown'));
    }
    for (const [w, b] of wildTiles) { const has = met(w); b.classList.toggle('has', has); b.classList.toggle('on', picked === w); b.setAttribute('aria-label', has ? noteText(w).name : t('wildUnknown')); }
    if (typeof picked === 'string') {
      const known = met(picked); text(E.pieceName, known ? noteText(picked).name : t('wildUnknown')); prose(E.pieceStory, known ? noteText(picked).note : t('wildUnknownNote')); fact(E.pieceFact, ''); return;
    }
    const p = level.treasures.find((q) => q.id === picked), has = p && got.includes(p.id);
    text(E.pieceName, p ? (has ? title(p.id, findText(p.kind)) : title(p.id, t('unknown'))) : t('museum'));
    prose(E.pieceStory, p ? (has ? storyText(p.kind) : t('unknownStory')) : t('museumHint')); fact(E.pieceFact, p && has ? factText(p.kind) : '');
  }
  const title = (id: number, name: string) => `${id + 1}. ${name.replace(/^(an?|the) /, '').replace(/^[a-z]/, (c) => c.toUpperCase())}`;

  function setShop(open: boolean) { if (open && albumOpen) setAlbum(false); shopOpen = open; E.drawer.classList.toggle('on', open); E.drawer.inert = !open; root.classList.toggle('shopping', open); }
  function titleButtons() {
    contBtn.hidden = !game.hasSave;
    newBtn.textContent = t(confirmNew ? 'confirm' : game.hasSave ? 'restart' : 'start');
    newBtn.classList.toggle('primary', !game.hasSave); newBtn.classList.toggle('warn', confirmNew);
  }
  function act(name: string) {
    switch (name) {
      case 'skip': tale = -1; stage.skip(); break;
      case 'shop': if (game.view.phase === 'playing') setShop(!shopOpen); break;
      case 'album': if (game.view.phase === 'playing') setAlbum(!albumOpen); break;
      case 'menu': setShop(false); setAlbum(false); game.dispatch({ type: 'pause' }); break;
      case 'resume': game.dispatch({ type: 'resume' }); break;
      case 'recover': game.dispatch({ type: 'resume' }); game.dispatch({ type: 'recover' }); break;
      case 'title': confirmNew = false; game.dispatch({ type: 'toTitle' }); titleButtons(); break;
      case 'continue': game.dispatch({ type: 'continue' }); break;
      case 'new': if (game.hasSave && !confirmNew) { confirmNew = true; titleButtons(); return; } confirmNew = false; game.dispatch({ type: 'newGame' }); break;
    }
  }
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    if (b.dataset.act) act(b.dataset.act);
    else if (b.dataset.buy) game.dispatch({ type: 'buy', id: b.dataset.buy as UpgradeId });
    else if (b.dataset.wild) { picked = b.dataset.wild as Wild; fillAlbum(); E.album.scrollTo({ top: 0, behavior: 'smooth' }); }
    else if (b.dataset.piece) { picked = Number(b.dataset.piece); fillAlbum(); }
    else if (b.dataset.lang) setLang(b.dataset.lang as Lang);
    else if (b.dataset.q) { prefs.quality = b.dataset.q as Prefs['quality']; setPrefs(); }
    if (e.detail > 0) b.blur();
  });
  root.addEventListener('input', (e) => { const i = e.target as HTMLInputElement; if (i.dataset.vol) { prefs[i.dataset.vol as 'sfx' | 'music'] = Number(i.value); setPrefs(); } });
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (tale > 1.5 && /^(Space|Enter|Escape)$/.test(e.code)) { e.preventDefault(); act('skip'); return; }
    if (e.code === 'KeyU') act('shop');
    if (e.code === 'KeyB') act('album');
    if (e.code === 'Escape') { if (shopOpen) setShop(false); else if (albumOpen) setAlbum(false); else if (game.view.phase === 'playing') act('menu'); else if (game.view.phase === 'paused') act('resume'); }
    if (game.view.phase === 'playing' && /^(Key[WASD]|Arrow)/.test(e.code)) firstDrive = true;
  });

  // Several things can happen in the same second, so banners wait for their turn.
  const queue: [string, string, string][] = [];
  function banner(small: string, big: string, sub: string, now = false) {
    if ((bannerTimer > 0 || root.classList.contains('fighting')) && !now) { if (queue.length < 3) queue.push([small, big, sub]); return; }
    const [a, b, c] = [...E.banner.children]; a.textContent = small; b.textContent = big; c.textContent = sub;
    E.banner.classList.remove('on'); void E.banner.offsetWidth; E.banner.classList.add('on'); bannerTimer = 4.6;
  }
  /** Nature notes wait until the screen is calm, then stay long enough to read. */
  const notes: Wild[] = []; let noteLeft = 0;
  function toast(msg: string, warn = false) {
    const p = document.createElement('p'); p.textContent = msg; if (warn) p.className = 'warn';
    E.toasts.append(p); while (E.toasts.children.length > 3) E.toasts.firstChild!.remove(); setTimeout(() => p.remove(), 3600);
  }
  function pop(msg: string, x: number, z: number, cls = '') {
    const p = stage.project(x, heightAt(x, z) + 3, z); if (!p.visible) return;
    const s = document.createElement('span'); s.textContent = msg; s.className = cls; s.style.left = `${p.x}px`; s.style.top = `${p.y}px`;
    E.pops.append(s); setTimeout(() => s.remove(), 1500);
  }

  function onEvent(e: GameEvent) {
    switch (e.type) {
      case 'dig': firstDig = true; break;
      case 'digFail': if (e.reason === 'locked') toast(say().locked(gatePct(current(game.view))), true); break;
      case 'magnet': pop(`+${fmt(e.money)}`, e.x, e.z, 'small'); break;
      case 'unload': { const s = level.stations[e.station]; pop(`+${fmt(e.money)}`, s.x, s.z); break; }
      case 'upgrade': toast(say().upgraded(upgradeText(e.id).name, e.level)); break;
      case 'treasure': pop(`+${fmt(e.treasure.value)}`, e.treasure.x, e.treasure.z); toast(say().found(findText(e.treasure.kind), fmt(e.treasure.value)));
        if (albumOpen) fillAlbum(); else { fresh++; picked = e.treasure.id; }
        if (game.view.treasuresFound.length === level.treasures.length) fullIn = 5.5;
        break;
      case 'dogJoined': banner(t('dogNew'), t('dogName'), t('dogSub')); break;
      case 'friendJoined': banner(t('dogNew'), t(`${e.who}Name`), t(`${e.who}Sub`)); notes.push(e.who); break;
      case 'squeak': pop(t('squeak'), e.x, e.z, 'small'); break;
      case 'damBroken': banner(t('damSmall'), t('damBig'), t('damSub'), true); break;
      case 'floodEnd': if (e.money) toast(say().washed(fmt(e.volume), fmt(e.money))); break;
      case 'throw': if (e.money) toast(say().shiny(fmt(e.money))); break;
      case 'honey': pop(say().honeyPaid(fmt(e.money)), e.x, e.z, 'small'); break;
      case 'corridorOpen': if (e.money) { banner(t('corridorSmall'), t(`${CROSSERS[e.zone]}Big`), t('corridorSub'), true); notes.push(CROSSERS[e.zone]); toast(`${t('corridor')} +${fmt(e.money)}`); } break;
      case 'bark': pop(t('woof'), e.x, e.z, 'small'); break;
      case 'happeningStart': banner(t(e.kind === 'rain' ? 'rainSmall' : 'truckSmall'), t(e.kind), t(e.kind === 'rain' ? 'rainSub' : 'truckSub')); break;
      case 'happeningEnd':
        if (e.bonus) banner(t(e.kind), t('perfect'), `+${fmt(e.bonus)}`);
        toast(say().caught(e.caught, e.total, fmt(e.money + e.bonus))); break;
      case 'catch': pop(`+${fmt(e.money)}`, e.x, e.z, e.combo > 4 ? '' : 'small'); if (e.combo > 2) pop(say().combo(e.combo), e.x, e.z - 1.6, 'small combo'); break;
      case 'zoneRestored': banner(zoneText(e.zone).name, t('revived'), t(e.zone < 4 ? 'animals' : 'allGreen')); break;
      case 'zoneUnlocked': if (!game.view.zones[e.zone - 1]?.restored) banner(t('barrier'), zoneText(e.zone).name, zoneText(e.zone).subtitle); else toast(say().opened(zoneText(e.zone).name)); break;
      case 'spiritStir': queue.length = 0; banner(t('stirSmall'), t('stirBig'), t('stirSub')); break;
      case 'spiritWake': queue.length = 0; banner(t('heapSmall'), t('heap'), t('heapSub'), true); break;
      case 'spiritLand': if (e.hit) pop(t('stuck'), game.view.vehicle.x, game.view.vehicle.z, 'small'); break;
      case 'spiritHit': pop(`+${fmt(e.money)}`, e.x, e.z, 'small'); break;
      case 'spiritLayer': if (e.layer < 3) banner(t('layerSmall'), t('layerBig'), t('layerSub'), true); break;
      case 'spiritFree': queue.length = 0; banner(t('freeSmall'), t('freeBig'), t('freeSub'), true); break;
      case 'bell': pop(t('dong'), level.spirit!.bell.x, level.spirit!.bell.z); if (e.first) { tale = 0; taleLine = -1; } break;
      case 'saveError': toast(t('saveError'), true); break;
      case 'finished': setShop(false); setAlbum(false); break;
      case 'reset': queue.length = notes.length = 0; noteLeft = 0; bannerTimer = 0; hinted.clear(); fresh = 0; picked = null; fullIn = 0; shownMoney = game.view.money; firstDig = game.view.totalProgress > 0; firstDrive = firstDig; E.banner.classList.remove('on'); E.toasts.replaceChildren(); E.pops.replaceChildren(); break;
    }
  }

  /** The bar shows progress towards restoration, so the gate is quoted on the same scale. */
  const gatePct = (z: number) => Math.ceil((level.zones[z].unlockAt / level.zones[z].restoredAt) * 100);
  let zoneNow = 0;
  function current(v: Readonly<GameView>) {
    const i = Math.floor((v.vehicle.x - level.originX) / level.cell), j = Math.floor((v.vehicle.z - level.originZ) / level.cell), z = level.zoneOf[j * level.cols + i];
    if (z !== undefined && z < level.zones.length) zoneNow = z;
    return zoneNow;
  }

  function tip(v: Readonly<GameView>): string {
    const touch = root.classList.contains('touch'), s = v.spirit;
    if (s.mode === 'stir' && Math.hypot(v.vehicle.x - s.x, v.vehicle.z - s.z) < level.spirit!.r + 4) return t('tipBack');
    if (s.mode === 'throw' && s.layer === 0) return t('tipDodge');
    if (s.mode === 'tired') return t(touch ? 'touchTipPeel' : 'tipPeel');
    if (s.mode === 'calm' && !s.rung) return t(touch ? 'touchTipBell' : 'tipBell');
    if (s.mode !== 'absent' && s.mode !== 'stir' && s.mode !== 'calm') return '';
    const full = v.cargo >= v.capacity * 0.98, level0 = Object.values(v.upgrades).every((n) => n === 0);
    if (v.nearStation !== null && v.cargo > 0.5) return t(touch ? 'touchTipUnload' : 'tipUnload');
    if (full) return t('tipFull');
    if (!firstDrive) return t(touch ? 'touchTipDrive' : 'tipDrive');
    if (!firstDig) return t(touch ? 'touchTipDig' : 'tipDig');
    if (level0 && game.upgrades.some((u) => v.money >= u.costs[0])) return t(touch ? 'touchTipBuy' : 'tipBuy');
    return '';
  }

  function update(v: Readonly<GameView>, dt: number) {
    if (v.phase !== phase) {
      phase = v.phase;
      E.title.classList.toggle('on', phase === 'title'); E.menu.classList.toggle('on', phase === 'paused'); 
      E.title.inert = phase !== 'title'; E.menu.inert = phase !== 'paused';
      E.hud.classList.toggle('on', phase === 'playing' || phase === 'paused'); E.hud.inert = phase !== 'playing';
      if (phase === 'title') { setShop(false); setAlbum(false); titleButtons(); }
      if (phase === 'finished') { endText(v); const was = stage.before(); E.past.hidden = !was; if (was) E.past.querySelector('img')!.src = was; }
      else tale = -1;
    }
    // A few words while the camera flies down, then the ending itself.
    if (tale >= 0 && (tale += dt) > TOUR) tale = -1;
    const over = phase === 'finished' && tale < 0; E.end.classList.toggle('on', over); E.end.inert = !over;
    E.tale.classList.toggle('on', tale >= 0); E.tale.inert = tale < 0;
    if (tale >= 0) {
      const slot = (tale - 1.2) / ((TOUR - 1.6) / 4), line = Math.floor(slot);
      if (line !== taleLine && line >= 0 && line < 4) { taleLine = line; prose(E.taleText, t((['tale1', 'tale2', 'tale3', 'tale4'] as const)[line])); }
      E.taleText.classList.toggle('on', slot >= 0 && slot - line < 0.84);
    }
    // On a phone the first real movement is the sign that driving is understood.
    if (!firstDrive && phase === 'playing' && Math.abs(v.vehicle.speed) > 0.6) firstDrive = true;
    if (bannerTimer > 0 && (bannerTimer -= dt) <= 0) { E.banner.classList.remove('on'); const next = root.classList.contains('fighting') ? undefined : queue.shift(); if (next) banner(...next); }
    if (fullIn > 0 && (fullIn -= dt) <= 0) banner(t('museum'), t('museumFull'), t('museumFullSub'));
    const z = current(v), zone = level.zones[z], p = v.zones[z];
    text(E.zone, zoneText(z).name);
    const pct = p.restored ? 100 : Math.min(99, Math.floor((p.progress / zone.restoredAt) * 100));
    text(E.zoneSub, p.restored ? t('restored') : say().cleared(pct < 10 ? ((p.progress / zone.restoredAt) * 100).toFixed(1) : String(pct)));
    E.zoneBar.style.width = `${pct}%`;
    E.gate.style.left = `${(zone.unlockAt / zone.restoredAt) * 100}%`; E.gate.hidden = z === level.zones.length - 1 || v.zones[z + 1].unlocked;
    v.zones.forEach((q, i) => {
      const [a, b] = boxes[i], h = (b - a) * (q.restored ? 1 : Math.min(1, q.progress / level.zones[i].restoredAt));
      clips[i].setAttribute('y', (b - h).toFixed(1)); clips[i].setAttribute('height', h.toFixed(1)); nows[i].classList.toggle('on', i === z);
    });
    shownMoney += (v.money - shownMoney) * Math.min(1, dt * 7); if (Math.abs(v.money - shownMoney) < 1) shownMoney = v.money;
    text(E.money, fmt(shownMoney));
    text(E.cargo, `${v.cargo.toFixed(v.capacity < 30 ? 1 : 0)} / ${fmt(v.capacity)} m³`);
    const fill = v.cargo / v.capacity; E.tank.style.width = `${Math.min(100, fill * 100)}%`; E.tank.parentElement!.classList.toggle('full', fill >= 0.98);

    let can = 0;
    for (const u of game.upgrades) {
      const n = v.upgrades[u.id], a = articles.get(u.id)!, max = n >= u.maxLevel, ok = !max && v.money >= u.costs[n];
      if (ok) can++;
      const key = `${n}${ok}`; if (a.dataset.key === key) continue; a.dataset.key = key;
      a.querySelectorAll('.pips i').forEach((q, i) => q.classList.toggle('on', i < n));
      a.querySelector('.fx')!.innerHTML = max ? effectText(u.id, n) : `${effectText(u.id, n)}<br><b>${effectText(u.id, n + 1)}</b>`;
      const b = a.querySelector<HTMLButtonElement>('.buy')!; b.disabled = !ok; b.textContent = max ? t('maxed') : fmt(u.costs[n]); b.setAttribute('aria-label', max ? say().isMax(upgradeText(u.id).name) : say().buy(upgradeText(u.id).name, fmt(u.costs[n])));
    }
    text(E.badge, can ? String(can) : ''); E.badge.hidden = !can;

    text(E.albumNew, fresh ? String(fresh) : ''); E.albumNew.hidden = !fresh;
    const h = v.happening;
    E.happening.classList.toggle('on', !!h && h.t > 4.6);
    if (h) { text(E.hapName, t(h.kind)); text(E.hapCount, `${h.caught} / ${h.total}`); }
    const way = v.corridors.find((c) => c.zone === z && !c.open && v.zones[z].unlocked && c.path.length > 0);
    E.trail.classList.toggle('on', !!way && !h);
    if (way) {
      // Points to the closest spot on the way that still needs digging.
      let far = Infinity, dx = 0, dz = 0;
      for (const p of way.path) if (!p.clear) { const x = p.x - v.vehicle.x, w = p.z - v.vehicle.z, l = Math.hypot(x, w); if (l < far) { far = l; dx = x; dz = w; } }
      E.trailArrow.style.transform = `rotate(${(Math.atan2(dx, -dz) * 180) / Math.PI}deg)`; text(E.trailFar, `${Math.round(far)} m`);
      E.trailBar.style.width = `${Math.round(way.progress * 100)}%`; if (phase === 'playing' && !hinted.has(z) && bannerTimer <= 0) { hinted.add(z); toast(t(`${CROSSERS[z]}Hint`)); }
    }
    const s = v.spirit, fight = s.mode === 'throw' || s.mode === 'tired' || s.mode === 'hurt';
    E.boss.classList.toggle('on', fight); root.classList.toggle('fighting', fight); root.classList.toggle('facing', fight || (s.mode === 'calm' && !s.rung)); root.classList.toggle('meeting', s.mode === 'wake' || s.mode === 'free');
    if (fight) pips.forEach((p, i) => p.classList.toggle('on', i < (2 - s.layer) * 5 + s.pieces));
    const ex = phase === 'playing' ? v.exhibit : null, key = `${ex}${getLang()}${v.treasuresFound.length}`;
    E.exhibit.classList.toggle('on', ex !== null && !h); root.classList.toggle('visiting', ex !== null && !h);
    if (ex !== null && key !== exhibitKey) {
      exhibitKey = key; const q = level.treasures.find((n) => n.id === ex)!, has = v.treasuresFound.includes(ex);
      text(E.exName, title(ex, has ? findText(q.kind) : t('unknown'))); prose(E.exStory, has ? storyText(q.kind) : t('unknownStory')); fact(E.exFact, has ? factText(q.kind) : '');
    }

    const calm = phase === 'playing' && !h && ex === null && !root.classList.contains('facing') && !shopOpen && !albumOpen && bannerTimer <= 0 && !queue.length;
    if (calm && noteLeft <= 0 && notes.length) { const who = notes.shift()!; draw(); (E.notePic as unknown as HTMLImageElement).src = wildTiles.get(who)!.querySelector('img')!.src; text(E.noteName, noteText(who).name); prose(E.noteText, noteText(who).note); noteLeft = 13; }
    if (calm && noteLeft > 0) noteLeft -= dt;
    const reading = calm && noteLeft > 0; E.note.classList.toggle('on', reading); root.classList.toggle('reading', reading);
    const hint = phase === 'playing' && !h && ex === null && !reading ? tip(v) : '';
    if (hint !== tipKey) { tipKey = hint; if (hint) E.tip.innerHTML = hint; E.tip.classList.toggle('on', !!hint); }

    // Points to the dog when it has found something and waits out of sight.
    let calling = false;
    if (phase === 'playing' && v.dog.active && (v.dog.mode === 'wait' || v.dog.mode === 'point' || v.dog.mode === 'lead')) {
      const away = Math.hypot(v.dog.x - v.vehicle.x, v.dog.z - v.vehicle.z), at = stage.project(v.dog.x, heightAt(v.dog.x, v.dog.z) + 1, v.dog.z);
      if (away > 9 && (!at.visible || away > 13)) {
        const me = stage.project(v.vehicle.x, v.vehicle.y + 1, v.vehicle.z), dx = v.dog.x - v.vehicle.x, dz = (v.dog.z - v.vehicle.z) * 0.72, l = Math.hypot(dx, dz) || 1;
        calling = true; E.dogmark.style.transform = `translate(${me.x + (dx / l) * 105}px, ${me.y + (dz / l) * 95}px)`;
        (E.dogmark.firstElementChild as HTMLElement).style.transform = `rotate(${(Math.atan2(dx, -dz) * 180) / Math.PI}deg)`;
      }
    }
    E.dogmark.classList.toggle('on', calling);

    // Points to the summit, then to the bell.
    const spot = s.mode === 'stir' ? s : s.mode === 'calm' && !s.rung ? level.spirit!.bell : null;
    const far = spot && phase === 'playing' ? Math.hypot(spot.x - v.vehicle.x, spot.z - v.vehicle.z) : 0;
    if (spot && far > 8) {
      const me = stage.project(v.vehicle.x, v.vehicle.y + 1, v.vehicle.z), dx = spot.x - v.vehicle.x, dz = (spot.z - v.vehicle.z) * 0.72, l = Math.hypot(dx, dz) || 1;
      E.goal.style.transform = `translate(${me.x + (dx / l) * 125}px, ${me.y + (dz / l) * 115}px)`; text(E.goalName, `${t(s.mode === 'stir' ? 'summit' : 'bell')} ${Math.round(far)} m`);
      (E.goal.firstElementChild as HTMLElement).style.transform = `rotate(${(Math.atan2(dx, -dz) * 180) / Math.PI}deg)`;
    }
    E.goal.classList.toggle('on', far > 8);

    // Points to the nearest open station once the hopper is nearly full.
    let show = false;
    if (phase === 'playing' && fill > 0.9 && v.nearStation === null && (s.mode === 'absent' || s.rung)) {
      const s = level.stations.filter((q) => v.zones[q.zone].unlocked).sort((a, b) => Math.hypot(a.x - v.vehicle.x, a.z - v.vehicle.z) - Math.hypot(b.x - v.vehicle.x, b.z - v.vehicle.z))[0];
      const me = stage.project(v.vehicle.x, v.vehicle.y + 1, v.vehicle.z);
      const dx = s.x - v.vehicle.x, dz = (s.z - v.vehicle.z) * 0.72, l = Math.hypot(dx, dz) || 1;
      show = true; E.arrow.style.transform = `translate(${me.x + (dx / l) * 150}px, ${me.y + (dz / l) * 130}px)`;
      (E.arrow.firstElementChild as HTMLElement).style.transform = `rotate(${(Math.atan2(dx, -dz) * 180) / Math.PI}deg)`;
    }
    E.arrow.classList.toggle('on', show);
  }
  const totalVolume = level.trash.reduce((a, b) => a + b, 0);
  const endText = (v: Readonly<GameView>) => { E.endText.replaceChildren(...say().ending(Math.max(1, Math.round(v.time / 60)), fmt(totalVolume), v.treasuresFound.length).split('<br>').map((line) => { const s = document.createElement('span'); s.style.display = 'block'; prose(s, line); return s; })); };

  /** Writes every fixed text in the current language. Texts with values refresh on the next update. */
  function relabel() {
    document.documentElement.lang = root.lang = t('htmlLang'); document.title = t('title');
    root.querySelectorAll<HTMLElement>('[data-t]').forEach((n) => { n.innerHTML = t(n.dataset.t as Key); });
    root.querySelectorAll<HTMLElement>('[data-ta]').forEach((n) => n.setAttribute('aria-label', t(n.dataset.ta as Key)));
    root.querySelectorAll<HTMLElement>('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === getLang()));
    for (const [id, a] of articles) { a.querySelector('.name')!.textContent = upgradeText(id).name; a.querySelector('.blurb')!.textContent = upgradeText(id).blurb; delete a.dataset.key; }
    exhibitKey = ''; fillAlbum();
    titleButtons(); if (phase === 'finished') endText(game.view);
  }
  onLang(relabel);
  setShop(false); setAlbum(false); setPrefs(false); relabel();
  // Pictures take a quarter of a second, so they are drawn while the title is still up.
  setTimeout(draw, 1200);
  return { update, onEvent };
}
