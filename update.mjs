// 每天自動執行：抓取最新資料，產生 data.json。任何一步失敗就停止，網站會保留前一天的版本。
import { fromYouTube } from './youtube.mjs';
import { makeReader } from './readings.mjs';
import fs from 'node:fs';
import * as OpenCC from 'opencc-js';
import { norm, build, stripSeason, linkTargets, videosIn, addExtra } from './build.mjs';
import { extract } from './extract.mjs';
const UA = `AnisongBook/1.0 (${process.env.SITE_CONTACT || 'https://github.com'})`;
const SPEED = +(process.env.SPEED ?? 1);           // 測試用，正式執行請維持 1
const wait = ms => new Promise(r => setTimeout(r, ms * SPEED));
async function ask(url, { body, tries = 8, pause = 3000 } = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'User-Agent': UA, Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify({ query: body }) });
      if (r.status === 429) { await wait((+r.headers.get('retry-after') || 30) * 1000); throw Error('429'); }
      if (!r.ok) throw Error('HTTP ' + r.status);
      const j = await r.json(); if (j.error || (body && !j.data)) throw Error(JSON.stringify(j.error || j.errors).slice(0, 200));
      return j;
    } catch (e) { if (i >= tries) throw Error(`${new URL(url).host}: ${e.message}`); await wait(pause + i * 1000); }
  }
}
/* AnimeThemes：OP、ED */
const yt = {};                                     // AnimeThemes 附的官方影片
async function getThemes() {
  const Q = 'id title{romaji english native} season format synonyms{text} series{nodes{title{romaji}}} resourcesV2{site externalId} themes{id type sequence group{name} song{title{romaji native} resourcesV2{site link} staff{role as relevance artist{name{main native}}}}}';
  const who = s => { const n = s.artist.name; return [n.native || n.main, n.native && n.native !== n.main ? n.main : '', s.as || '']; }, out = [];
  for (let y = 1963; y <= new Date().getFullYear() + 1; y++) {
    const l = []; let c = '';
    do {
      const d = (await ask('https://graphql.animethemes.moe/', { body: `{animeConnection(pagination:{first:100${c ? `,after:"${c}"` : ''}},filter:{year:${y}},sort:[ID_DESC]){nodes{${Q}} pageInfo{hasNextPage endCursor}}}` })).data.animeConnection;
      l.push(...d.nodes); c = d.pageInfo.hasNextPage ? d.pageInfo.endCursor : ''; await wait(700);
    } while (c);
    out.push([y, l.filter(a => a.themes.length).map(a => {
      const id = s => a.resourcesV2.find(r => r.site === s && r.externalId)?.externalId || 0;
      return { id: a.id, a: a.title.romaji, n: a.title.native || '', e: a.title.english || '', sy: a.synonyms.map(x => x.text), se: a.season || '', mf: a.format || '', sr: a.series.nodes.map(x => x.title.romaji), al: id('ANILIST'), mal: id('MAL'),
        th: a.themes.map(t => { const links = (t.song?.resourcesV2 || []).filter(r => /^YOUTUBE/.test(r.site)).map(r => r.link); if (links.length) yt[t.id] = links; const st = (t.song?.staff || []).slice().sort((p, q) => p.relevance - q.relevance), by = (...r) => st.filter(s => r.includes(s.role)).map(who); return { id: t.id, ty: t.type, q: t.sequence || 0, gr: t.group?.name || '', s: t.song?.title.romaji || '', n: t.song?.title.native || '', p: by('Performance', 'Featuring'), c: by('Composition'), l: by('Lyrics'), m: by('Arrangement') }; }) };
    })]);
  }
  return out;
}
/* Wikidata：日文名、中文名、原作種類、對應的維基頁面 */
async function getWikidata() {
  const q = async s => (await ask('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(s), { pause: 15000 })).results.bindings;
  const v = x => x?.value || '', art = x => decodeURIComponent(v(x.art).split('/wiki/')[1]).replace(/_/g, ' '), lab = {}, base = {}, opt = ['ja', 'zh-tw', 'zh-hant', 'zh'].map((l, i) => `OPTIONAL{?i rdfs:label ?l${i} FILTER(lang(?l${i})="${l}")}`).join(' ');
  const at = k => lab[k] ??= { ja: '', zh: '', p: [] };
  for (const x of await q(`SELECT ?mal ?l0 ?l1 ?l2 ?l3 ?art WHERE{?i wdt:P4086 ?mal. ${opt} OPTIONAL{?art schema:about ?i; schema:isPartOf <https://ja.wikipedia.org/>}}`)) { const o = at(v(x.mal)); o.ja ||= v(x.l0); o.zh ||= v(x.l1) || v(x.l2) || v(x.l3); if (x.art) { o.p.push(art(x)); o.own ||= art(x); } }
  for (const x of await q('SELECT DISTINCT ?mal ?art WHERE{?i wdt:P4086 ?mal. {?i wdt:P144 ?b}UNION{?i wdt:P179 ?b}UNION{?i wdt:P8345 ?b} ?art schema:about ?b; schema:isPartOf <https://ja.wikipedia.org/>}')) at(v(x.mal)).p.push(art(x));
  for (const x of await q('SELECT ?mal ?t WHERE{?i wdt:P4086 ?mal; wdt:P144 ?b. ?b wdt:P31 ?t}')) (base[v(x.mal)] ??= []).push(v(x.t).split('/').pop());
  const titles = {};
  for (const t of ['Q134556', 'Q7366', 'Q105543609']) for (const c of ['wdt:P495 wd:Q17', 'wdt:P407 wd:Q5287']) {
    for (const x of await q(`SELECT ?ja ?en (GROUP_CONCAT(?p;separator="|") AS ?ps) WHERE{ ?i wdt:P31 wd:${t}; ${c}. ?i rdfs:label ?ja FILTER(lang(?ja)="ja") ?i rdfs:label ?en FILTER(lang(?en)="en") OPTIONAL{?i wdt:P175 ?q. ?q rdfs:label ?p FILTER(lang(?p)="ja")} } GROUP BY ?i ?ja ?en`)) titles[v(x.ja) + v(x.ps)] = [v(x.ja), v(x.en), v(x.ps)];
    await wait(1500);
  }
  return { lab, base, titles: Object.values(titles).filter(t => /[\u3040-\u30ff\u4e00-\u9fff]/.test(t[0]) && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(t[1])) };
}
/* 日文維基百科：挿入歌、作品類型 */
async function getWiki(themes, lab) {
  const want = new Set();
  for (const [, l] of themes) for (const a of l) { const w = lab[a.mal], nm = a.n || w?.ja || ''; w?.p.forEach(p => want.add(p)); if (!w?.p.length || !w.p.some(p => { const a = norm(p.replace(/ \(.*\)$/, '')), b = norm(stripSeason(nm)); return a && b && (a.includes(b) || b.includes(a)); })) { const n = a.n || w?.ja; if (n) { const s = stripSeason(n); if (s && !/[|#<>\[\]{}]/.test(s)) want.add(s); } } }
  const T = [...want], pages = {}, redir = {};
  for (let i = 0; i < T.length; i += 25) {
    let cont = {};
    do {
      const j = await ask('https://ja.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', maxlag: '5', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: T.slice(i, i + 25).join('|'), ...cont }));
      for (const r of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) redir[r.from] = r.to;
      for (const p of j.query?.pages || []) { const t = p.revisions?.[0]?.slots.main.content; if (t) pages[p.title] = extract(t); }
      cont = j.continue; await wait(500);
    } while (cont);
  }
  return { pages, redir };
}
/* 中文維基百科：中文作品名（台灣用字） */
async function getChinese(pages) {
  const P = Object.keys(pages), link = {}, zh = {};
  for (let i = 0; i < P.length; i += 50) {
    let cont = {};
    do { const j = await ask('https://ja.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', maxlag: '5', prop: 'langlinks', lllang: 'zh', lllimit: '500', titles: P.slice(i, i + 50).join('|'), ...cont })); for (const p of j.query?.pages || []) if (p.langlinks) link[p.title] = p.langlinks[0].title; cont = j.continue; await wait(400); } while (cont);
  }
  const T = [...new Set(Object.values(link))], tw = {};
  for (let i = 0; i < T.length; i += 50) {
    const c = T.slice(i, i + 50), j = await ask('https://zh.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', maxlag: '5', prop: 'info', inprop: 'varianttitles', redirects: '1', titles: c.join('|') })), rd = {}, by = {};
    for (const r of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) rd[r.from] = r.to;
    for (const p of j.query?.pages || []) by[p.title] = p.varianttitles?.['zh-tw'] || p.title;
    for (const x of c) { let y = x; for (let k = 0; k < 3 && rd[y]; k++) y = rd[y]; tw[x] = by[y] || x; }
    await wait(400);
  }
  for (const p in link) zh[p] = tw[link[p]];
  // 日文維基把原作和動畫寫在同一頁時，找找看中文維基有沒有獨立的動畫條目
  const Q = [], anime = {}, movie = {}; for (const p in link) if (!/アニメ/.test(p) && !/[動动][畫画]/.test(link[p])) for (const x of [' (動畫)', ' (電視動畫)', '動畫版', ' (動畫電影)']) Q.push([link[p].replace(/ \([^()]*\)$/, '') + x, p, x]);
  // 中文字在網址裡很長，依長度分批，避免超過維基的網址上限
  const packs = []; let len = 1e9; for (const x of Q) { const n = encodeURIComponent(x[0]).length + 3; if (len + n > 5000 || packs.at(-1).length >= 50) { packs.push([]); len = 0; } packs.at(-1).push(x); len += n; }
  for (const c of packs) try {
    const j = await ask('https://zh.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', maxlag: '5', prop: 'langlinks', lllang: 'ja', lllimit: '500', redirects: '1', converttitles: '1', titles: c.map(x => x[0]).join('|') }), { tries: 2 }), to = {}, by = {};
    for (const r of [...(j.query?.normalized || []), ...(j.query?.converted || []), ...(j.query?.redirects || [])]) to[r.from] = r.to;
    for (const p of j.query?.pages || []) if (!p.missing) by[p.title] = p;
    for (const [t, p, x] of c) { let y = t; for (let k = 0; k < 4 && to[y]; k++) y = to[y]; const g = by[y]; if (!g || y === link[p] || g.title === link[p]) continue; const o = x === ' (動畫電影)' ? movie : anime; o[p] ||= [g.title, g.langlinks?.[0]?.title || '']; }
    await wait(200);
  } catch (e) { console.log('略過一批動畫條目查詢', e.message); }
  log('獨立的中文動畫條目', Object.keys(anime).length + Object.keys(movie).length);
  return { zh, link, anime, movie };
}
/* YouTube oEmbed：影片標題與頻道，用來判斷版本和能不能嵌入。每天只查新的影片，舊的約每月重查一次 */
async function getVideoMeta(ids, old) {
  const meta = {}, day = Math.floor(Date.now() / 864e5), todo = []; let bad = 0;
  for (const id of ids) { if (id in old) meta[id] = old[id]; if (!(id in old) || [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 30 === day % 30) todo.push(id); }
  for (const id of todo) {
    try {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { headers: { 'User-Agent': UA } });
      if (r.ok) { const j = await r.json(); meta[id] = [j.title, j.author_name]; bad = 0; }
      else if ([400, 401, 403, 404].includes(r.status)) { meta[id] = r.status; bad++; } else { await wait(20000); bad++; }
    } catch { bad++; }
    if (bad > 40) { console.log('YouTube 暫時不回應，其餘影片明天再查'); for (const x of todo) if (typeof meta[x] === 'number' && !(x in old)) delete meta[x]; else if (x in old) meta[x] = old[x]; break; }
    await wait(250);
  }
  return meta;
}
/* 日文維基百科歌曲條目：官方影片 */
async function getVideos(wiki) {
  const T = [...new Set(Object.values(wiki.pages).flatMap(p => linkTargets(p.ex)))], mv = {}, redir = {};
  for (let i = 0; i < T.length; i += 40) {
    let cont = {};
    do {
      const j = await ask('https://ja.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', maxlag: '5', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: T.slice(i, i + 40).join('|'), ...cont }));
      for (const r of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) redir[r.from] = r.to;
      for (const p of j.query?.pages || []) { const v = videosIn(p.revisions?.[0]?.slots.main.content || ''); if (v.length) mv[p.title] = v; }
      cont = j.continue; await wait(500);
    } while (cont);
  }
  return { mv, redir, yt };
}
/* MusicBrainz：OST（每次查詢最多 500 筆，所以依年份分批） */
async function getOst() {
  const A = 'secondarytype:soundtrack AND (tag:anime OR releasegroup:"TVアニメ" OR releasegroup:アニメ OR releasegroup:"the animation")', out = {}, Y = new Date().getFullYear() + 1;
  const parts = [['ins', '(releasegroup:"挿入歌" OR releasegroup:"劇中歌")'], ['p1900', A + ' AND firstreleasedate:[1900 TO 1999]']];
  for (let y = 2000; y <= Y; y += 3) parts.push(['p' + y, `${A} AND firstreleasedate:[${y} TO ${y + 2}]`]);
  for (const [k, q] of parts) {
    out[k] = [];
    for (let off = 0, n = 1; off < n && off < 500; off += 100) {
      const j = await ask(`https://musicbrainz.org/ws/2/release-group?fmt=json&limit=100&offset=${off}&query=${encodeURIComponent(q)}`, { tries: 20, pause: 1500 }); n = j.count;
      for (const r of j['release-groups']) out[k].push({ id: r.id, s: r.title, d: r['first-release-date'] || '', tags: (r.tags || []).map(t => t.name), c: (r['artist-credit'] || []).map(c => [c.name, (c.artist.aliases || []).find(a => a.locale === 'en')?.name || '']) });
      await wait(1300);
    }
  }
  return out;
}
/* 新出現的作品才向 AniList 確認是否為成人作品或非日本作品；不儲存其他資料 */
async function getBlocked(themes, known) {
  const ids = [...new Set(themes.flatMap(([, l]) => l.map(a => a.al)).filter(i => i && !known.has(i)))], bad = [];
  for (let i = 0; i < ids.length; i += 200) {
    const c = ids.slice(i, i + 200);
    for (let p = 1, more = true; more; p++) {
      const one = (n, f) => `${n}:Page(page:${p},perPage:50){pageInfo{hasNextPage} media(id_in:[${c}],type:ANIME,${f}){id}}`;
      const d = (await ask('https://graphql.anilist.co', { body: `{${one('x', 'isAdult:true')} ${['CN', 'KR', 'TW'].map(k => one(k, `countryOfOrigin:"${k}"`)).join(' ')}}` })).data;
      more = Object.values(d).some(v => v.pageInfo.hasNextPage); for (const v of Object.values(d)) bad.push(...v.media.map(m => m.id)); await wait(9000);
    }
  }
  return bad;
}
const prev = JSON.parse(fs.readFileSync('data.json')), first = JSON.parse(fs.readFileSync('blocklist.json'));
const log = (k, n) => console.log(new Date().toISOString().slice(11, 19), k, n);
const themes = await getThemes(); addExtra(themes, { yt }, JSON.parse(fs.readFileSync('extra-songs.json'))); log('動畫', themes.reduce((n, [, l]) => n + l.length, 0));
const block = [...first, ...await getBlocked(themes, new Set([...first, ...prev.anime.map(a => a[10])]))]; log('排除', block.length);
const { lab, base, titles } = await getWikidata(); log('Wikidata', Object.keys(lab).length);
const wiki = await getWiki(themes, lab); log('維基頁面', Object.keys(wiki.pages).length);
({ zh: wiki.zh, link: wiki.zhPage, anime: wiki.zhAnime, movie: wiki.zhMovie } = await getChinese(wiki.pages)); log('中文名', Object.keys(wiki.zh).length);
const video = await getVideos(wiki); log('影片條目', Object.keys(video.mv).length);
const ost = await getOst(); log('OST', Object.values(ost).flat().length);
const names = JSON.parse(fs.readFileSync('zh-names.json'));
const reader = await makeReader(), titleFix = JSON.parse(fs.readFileSync('title-fixes.json'));
// 只有羅馬字的歌手、作曲家：到 Wikidata 查日文名和中文名，查過的存起來，30 天重查一次
const PJ = 'people-ja.json'; let pj = { t: 0, m: {} }; try { pj = JSON.parse(fs.readFileSync(PJ)); } catch {} if (Date.now() / 864e5 - pj.t > 30) pj = { t: Math.floor(Date.now() / 864e5), m: {}, old: pj.m };
async function getPeople(data) {
  const CJ = /[\u3040-\u30ff\u4e00-\u9fff]/, used = new Set(data.songs.flatMap(s => [...s[7], ...s[9], ...s[10], ...s[11]]));
  const N = [...used].map(i => data.people[i]).filter(p => !CJ.test(p[0] + p[1])).map(p => p[0]).filter(n => /^[A-Za-zĀ-ž'’\-]+(?: [A-Za-zĀ-ž'’\-]+){1,2}$/.test(n) && !/[a-z][A-Z]/.test(n) && !(n in pj.m));
  const short = n => n.replace(/uu/gi, m => m[0]).replace(/ou(?![aeiou])/g, 'o').replace(/Ou/g, 'O').replace(/oo/g, 'o').replace(/Oo/g, 'O'), vars = n => { const a = new Set([n, short(n)]); for (const x of [...a]) { const w = x.split(' '); if (w.length === 2) a.add(w[1] + ' ' + w[0]); } return [...a]; };
  for (let i = 0; i < N.length; i += 40) {
    const L = N.slice(i, i + 40), V = [...new Set(L.flatMap(vars))];
    const j = await ask('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(`SELECT DISTINCT ?n ?i ?m ?ja ?zh WHERE{VALUES ?n{${V.map(x => JSON.stringify(x) + '@en').join(' ')}} {?i rdfs:label ?n BIND(1 AS ?m)}UNION{?i skos:altLabel ?n BIND(0 AS ?m)} ?i wdt:P106 ?o. VALUES ?o{${'Q177220 Q2405480 Q622807 Q488205 Q753110 Q36834 Q639669 Q33999 Q822146 Q183945 Q1198887 Q855091 Q386854 Q970153 Q55960555 Q10800557 Q10798782'.split(' ').map(x => 'wd:' + x).join(' ')}} ?i rdfs:label ?ja FILTER(lang(?ja)="ja") OPTIONAL{?i rdfs:label ?zh FILTER(lang(?zh)="zh")}}`), { pause: 15000, tries: 3 });
    const by = {}; for (const b of j.results.bindings) (by[b.n.value] ??= []).push([b.ja.value.replace(/\s*[（(].*$/, ''), (b.zh?.value || '').replace(/\s*[（(].*$/, ''), +b.m.value]);
    for (const n of L) { const c = new Map(); for (const v of vars(n)) for (const x of by[v] || []) if (CJ.test(x[0])) { const o = c.get(x[0]); c.set(x[0], o ? [o[0], o[1] || x[1], o[2] | x[2]] : x); } pj.m[n] = [...c.values()]; }
    await wait(700);
  }
  return N.length;
}
const make = () => build({ peopleJa: { ...pj.old, ...pj.m }, reader, titleFix, names, themes, wd: { lab, base, titles, block, ost }, wiki, video, toTW: OpenCC.Converter({ from: 'cn', to: 'twp' }), date: new Date().toISOString() });
const old = fs.existsSync('video-meta.json') ? JSON.parse(fs.readFileSync('video-meta.json')) : {};
// 人工指定的官方影片：{歌曲代號: YouTube 影片編號}
const fixed = JSON.parse(fs.readFileSync('video-fixes.json')), withFixed = x => { for (const s in fixed) x[s] = [...new Set([...(x[s] || []), ...[].concat(fixed[s])])]; return x; }; video.extra = withFixed({});
let draft = make(); try { const n = await getPeople(draft); log('查日文人名', n); if (n) draft = make(); } catch (e) { console.log('人名查詢失敗，沿用已查過的', e.message); } fs.writeFileSync(PJ, JSON.stringify(pj));
let yt2 = { extra: {}, meta: {}, on: false };
// Wikidata 上登記的官方 YouTube 頻道（P2397），只查本站出現的歌手
const artistChannels = async () => {
  const used = new Set(draft.songs.flatMap(s => s[2] < 3 ? s[7] : [])), names = [...used].map(i => draft.people[i][0].replace(/["\\\n]/g, '')).filter(n => n.length > 1), out = new Set();
  for (let i = 0; i < names.length; i += 45) { const j = await ask('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(`SELECT DISTINCT ?c WHERE{VALUES ?n{${names.slice(i, i + 45).map(n => `"${n}"@ja`).join(' ')}} ?i rdfs:label ?n; wdt:P2397 ?c.}`), { pause: 15000, tries: 3 }); for (const b of j.results.bindings) out.add(b.c.value); await wait(600); }
  return out;
};
try { yt2 = await fromYouTube(draft, draft.candidates, artistChannels); } catch (e) { console.log('YouTube 補影片失敗，沿用原本的影片', e.message); }
video.extra = withFixed(yt2.extra); for (const k in yt2.meta) old[k] = yt2.meta[k];
video.meta = yt2.on ? { ...await getVideoMeta(make().candidates.filter(id => !(id in yt2.meta)), old), ...yt2.meta } : await getVideoMeta(make().candidates, old); log('影片', Object.keys(video.meta).length);
const data = make(); log('羅馬字改回日文歌名', data.fixes.length); log('由維基表格新增', data.added); log('人名補日文', data.renamed); log('補上歌手', data.sung); for (const k of ['added', 'renamed', 'near2', 'sung']) delete data[k]; delete data.candidates; delete data.fixes; log('可播放', data.stats.video); log('同時有完整版和 TV 版', data.stats.tv);
const count = d => d.songs.reduce((c, s) => (c[s[2]]++, c), [0, 0, 0, 0]), a = count(prev), b = count(data);
log('OP／ED／劇中歌／OST', b.join('／') + '（上次 ' + a.join('／') + '）');
// 某一類突然少了兩成以上，多半是來源出錯，不要覆蓋
if (b.some((n, i) => n < a[i] * .8)) throw Error('資料量異常減少，保留上一版');
fs.writeFileSync('data.json', JSON.stringify(data));
fs.writeFileSync('video-meta.json', JSON.stringify(video.meta));
