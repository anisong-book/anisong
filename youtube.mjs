// 用 YouTube Data API 從官方頻道補影片。金鑰放在 GitHub Secrets 的 YT_API_KEY，沒有設定就整段略過。
// 搜尋每天只有 100 次，所以主要做法是讀官方頻道的影片清單（每 50 支 1 單位），在這裡比對歌名。
import fs from 'fs';
import { norm, videoClass, NOT, stripSeason } from './build.mjs';
const KEY = process.env.YT_API_KEY, FILE = 'yt-state.json', DAY = Math.floor(Date.now() / 864e5);
const CJK = /[\u3040-\u30ff\u4e00-\u9fff]/, LIMIT = +(process.env.YT_UNITS || 8500), FIND = +(process.env.YT_SEARCH || 90);
let units = 0, out = false;
async function api(path, p, search) {
  if (out || (!search && units >= LIMIT)) return null;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams({ ...p, key: KEY })); if (!search) units++;
      const j = await r.json(); if (r.ok) return j; const why = j.error?.errors?.[0]?.reason || r.status;
      if (/quota|dailyLimit/i.test(why)) { if (!search) out = true; console.log('YouTube 今日額度用完，明天繼續'); return null; }
      if (r.status === 404 || r.status === 400 && !/key/i.test(j.error?.message || '')) return { items: [] };
      if (r.status === 400 || r.status === 403) { out = true; console.log('YouTube 金鑰無法使用：', String(j.error?.message || why).replace(KEY, '***').slice(0, 160)); return null; }
    } catch (e) { if (i === 3) { console.log('YouTube 連線失敗', e.cause?.code || e.name); return null; } }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  return null;
}
async function pool(list, n, f) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length && !out) await f(list[i++]); })); }
// 授權動畫平台的頻道：影片很多，第一次讀得比較深，而且只採用片頭曲、片尾曲影片
let WIDE = {}; try { WIDE = JSON.parse(fs.readFileSync('yt-channels.json')); } catch {}
const wideName = new Set(Object.values(WIDE)), THEME = /\b(?:opening|ending|theme song|music video|NC ?(?:OP|ED)|OP ?\d*|ED ?\d*)\b/i, NOTSONG = /\bdub(?:bed)?\b|english (?:ver|cover)|sung by|\bevery\b|\btop \d|\bbest\b|\ball\b.*(?:openings|endings)|openings|endings|explained|react|\bAMV\b|compilation|mashup|piano|guitar|behind/i;
const secs = d => { const m = String(d).match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || []; return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0); };
/* 影片現況：標題、頻道、能不能嵌入、台灣能不能看、長度 */
async function details(ids) {
  const meta = {}, ch = {}, packs = []; for (let i = 0; i < ids.length; i += 50) packs.push(ids.slice(i, i + 50));
  await pool(packs, 4, async c => {
    const j = await api('videos', { part: 'snippet,status,contentDetails', id: c.join(','), maxResults: 50 }); if (!j) return;
    for (const id of c) meta[id] = 404;
    for (const v of j.items || []) { const rr = v.contentDetails?.regionRestriction, bad = !v.status?.embeddable || v.status.privacyStatus === 'private' || rr?.blocked?.includes('TW') || rr?.allowed && !rr.allowed.includes('TW') || v.contentDetails?.contentRating?.ytRating; meta[v.id] = bad ? 403 : [v.snippet.title, v.snippet.channelTitle, secs(v.contentDetails?.duration)]; ch[v.id] = [v.snippet.channelId, v.snippet.channelTitle]; }
  });
  return { meta, ch };
}
/* 影片標題 → 歌曲：歌名要完全出現，而且歌手或作品也要對得上 */
// 不是原曲本身：卡拉 OK、翻唱、舞蹈、片段、改編、歌迷頻道
const SKIP = /karaoke|歌ってみた|歌います|歌おう|歌う会|digest|ダイジェスト|お手本|振り?付|relay dance|dance ?(?:practice|video|movie|ver|cover)|ダンス(?:動画|ver|プラクティス|レッスン)|踊って|講座|レッスン|弾き語り|演奏してみた|ピアノ(?:ver|アレンジ)|piano ver|full album|再生リスト|#shorts|全曲|視聴|試聴|trailer|teaser|reaction|off vocal|\binst\b|featuring [「"]|arrange|アレンジ|反転|リアクション|生歌|recording movie|レコーディング|メイキング|解禁|発売|リリース(?:決定|記念)|メッセージ動画|コメント|特番|ラジオ|生配信|配信(?:中|開始)|告知|紹介/i, FAN = /fan ?channel|ファン(?:チャンネル|クラブ)|切り抜き|clips?$/i;
export function makeMatcher(data) {
  const key = new Map(), P = data.people, strip = t => String(t).normalize('NFKC').replace(/[(（\[【〈<~〜][^()（）\[\]【】〈〉<>~〜]*[)）\]】〉>~〜]/g, ' ');
  data.songs.forEach((s, i) => { if (s[2] === 3 || s[4] === '專輯') return; for (const k of new Set([s[5], s[6]].filter(Boolean).flatMap(t => [norm(t), norm(strip(t))]))) if (k.length > 1 || CJK.test(k)) (key.get(k) || key.set(k, []).get(k)).push(i); });
  const who = s => s[7].flatMap(i => P[i]).flatMap(n => [n, ...String(n).split(/[（()）]|CV[.:：]?|feat\.?|starring| from /i)]).map(norm).filter(n => n.length > 1);
  const by = new Map(data.songs.map(s => [s[0], s])), works = new Set(data.anime.flatMap(a => [a[0], a[2]]).map(norm).filter(Boolean));
  // 平台常把歌名翻成英文，所以另外用「作品＋第幾首片頭／片尾曲」來對
  const show = new Map(); data.anime.forEach((a, i) => { for (const n of new Set([a[0], a[1], ...String(a[3] || '').split('|')].map(norm))) if (n.length > 2) (show.get(n) || show.set(n, []).get(n)).push(i); });
  // 別名剛好是另一個系列作品名稱的開頭時（例如 Demon Slayer），不用來對
  const allNames = [...show.keys()].sort(), clash = new Map(), head = (i, f, n) => norm(data.anime[i][f]).replace(/^(?:gekijouban|劇場版)/, '').slice(0, n), kin = (i, j) => head(i, 1, 5) === head(j, 1, 5) || head(i, 0, 3) === head(j, 0, 3), vague = (n, i) => {
    const k = n + '|' + i; if (clash.has(k)) return clash.get(k); const a = data.anime[i]; if (norm(a[0]) === n || norm(a[1]) === n) { clash.set(k, false); return false; }
    let lo = 0, hi = allNames.length; while (lo < hi) { const m = lo + hi >> 1; allNames[m] < n ? lo = m + 1 : hi = m; } let bad = false;
    for (; lo < allNames.length && allNames[lo].startsWith(n) && !bad; lo++) bad = show.get(allNames[lo]).some(j => j !== i && !kin(i, j));
    clash.set(k, bad); return bad;
  };
  const themes = new Map(); data.songs.forEach(s => { if (s[2] < 2 && !s[4]) { const k = s[1] + '|' + s[2]; (themes.get(k) || themes.set(k, []).get(k)).push(s); } });
  const slot = title => {
    const m = title.normalize('NFKC').match(/^(.+?)[\s\-–—|:]*\b(opening|ending)\b(?:\s+theme)?\s*(\d+)?(?=\s*(?:$|[|"“\-–—:]))/i); if (!m) return [];
    const c = (show.get(norm(m[1])) || []).filter(i => !vague(norm(m[1]), i)).map(i => { const l = themes.get(i + '|' + (/^o/i.test(m[2]) ? 0 : 1)) || []; return m[3] ? l.filter(s => (s[3] || 1) === +m[3]) : l; }).filter(l => l.length);
    return c.length === 1 && new Set(c[0].map(s => norm(s[5]))).size === 1 ? [c[0][0][0]] : [];
  };
  const byName = (title, channel) => {
    const wide = wideName.has(channel); if (wide && (!THEME.test(title) || NOTSONG.test(title))) return [];
    if (NOT.test(title) || SKIP.test(title.normalize('NFKC')) || FAN.test(channel) || videoClass(title, channel) === 'n') return [];
    const T = title.normalize('NFKC'), N = norm(T + '|' + channel), c = new Set([T, strip(T), ...[...T.matchAll(/[「『“"]([^「」『』“”"]+)[」』”"]/g)].map(m => m[1]), ...T.split(/\s+[-–—―|｜:：]\s+|[\/／|｜【】\[\]「」『』“”"]|\s[-–—]|\s{2,}|(?:official|music|lyric|オフィシャル|ミュージック)\s*(?:music\s*)?(?:video|audio|mv|ビデオ)/i), ...(wide ? T.split(/\s+by\s+|\s*[|｜:：()（）"“”]\s*|\s[-–—]\s/i) : [])].flatMap(x => [norm(x), norm(strip(x || ''))]).filter(Boolean)), res = new Set();
    for (const k of c) for (const i of key.get(k) || []) { const s = data.songs[i], a = data.anime[s[1]] || [], w = who(s), singer = w.some(n => N.includes(n)), work = [a[0], a[2], a[1], stripSeason(a[0] || ''), ...(wide ? String(a[3] || '').split('|') : [])].map(norm).some(n => n.length > 2 && n !== k && N.includes(n)); if (singer || work && (!s[7].length || k.length > 3 && !w.length)) res.add(s[0]); else if (work && k.length > 2 && ![a[0], a[2]].some(w => norm(w).includes(k)) && /op|ed|オープニング|エンディング|主題歌|ノンクレジット|挿入歌|opening|ending/i.test(T)) res.add(s[0]); }
    if (res.size < 2) return [...res];
    // 同時對到好幾個歌名時：整句相符的優先；歌名剛好是作品名或歌手名的不算
    let l = [...res].map(x => by.get(x)); const full = l.filter(s => [s[5], s[6]].some(t => t && (norm(t) === norm(T) || norm(T).includes(norm(t)) && norm(t) !== norm(strip(t))))); if (full.length && new Set(l.map(s => norm(strip(s[5])))).size === 1) l = full;
    const real = l.filter(s => { const k = norm(s[5]); return ![...works].some(w => w.startsWith(k)) && !who(s).includes(k); }); if (real.length && new Set(l.map(s => norm(s[5]))).size > 1) l = real;
    return l.map(s => s[0]);
  };
  const type = new Map(data.songs.map(s => [s[0], s[2]]));
  return (title, channel) => {
    if (!wideName.has(channel)) return byName(title, channel); if (!THEME.test(title) || NOTSONG.test(title)) return [];
    const op = /\b(?:opening|NC ?OP|OP ?\d*)\b/i.test(title), ed = /\b(?:ending|NC ?ED|ED ?\d*)\b/i.test(title);
    const l = byName(title, channel).filter(i => op === ed || type.get(i) === (op ? 0 : 1)); return l.length ? l : slot(title);
  };
}
/* 頻道像不像這位歌手的官方頻道 */
const official = (name, ch) => { const a = norm(name), b = norm(ch); return a.length > 1 && (b === a || b === a + 'topic' || / - Topic$/.test(ch) && b.startsWith(a) || b.includes(a) && /official|公式|オフィシャル|vevo|channel|チャンネル|music/i.test(ch) && b.length <= a.length + 24); };
export async function fromYouTube(data, known, wikidata) {
  let st = { ch: {}, hit: {}, ask: {} }; try { st = { ...st, ...JSON.parse(fs.readFileSync(FILE)) }; } catch {}
  // YouTube 規定資料最多保存 30 天，太久沒有重新確認就不再使用
  if (DAY - (st.ok || DAY) > 29) { st.hit = {}; fs.writeFileSync(FILE, JSON.stringify(st)); }
  const hits = () => { const m = {}; for (const [v, l] of Object.entries(st.hit)) for (const s of l) (m[s] ??= []).push(v); return m; };
  if (!KEY) { console.log('沒有設定 YT_API_KEY，略過 YouTube 補影片'); return { extra: hits(), meta: {}, on: false }; }
  const match = makeMatcher(data), t0 = Date.now(), late = () => Date.now() - t0 > 22 * 6e4;
  // 1. 已採用的影片每天重新確認，同時得到官方頻道名單
  const d0 = await details([...new Set([...known, ...Object.keys(st.hit)])]), meta = d0.meta; if (Object.keys(meta).length) st.ok = DAY;
  const singers = new Set(data.songs.flatMap(s => s[7]).flatMap(i => data.people[i]).map(norm).filter(n => n.length > 1)), K = new Set(known);
  for (const [id, [c, n]] of Object.entries(d0.ch)) if (K.has(id) && (singers.has(norm(n)) || /公式|official|オフィシャル|アニメ|anime|レコード|records|channel|チャンネル|vevo|ミュージック|music ?(japan|entertainment)|\bch\.?$| - Topic$/i.test(n))) st.ch[c] ??= [0, 0];
  // 規則改進後，已採用的影片也重新比對
  for (const v of Object.keys(st.hit)) { if (typeof meta[v] === 'number') delete st.hit[v]; else if (meta[v]) { const l = match(meta[v][0], meta[v][1]); if (l.length) st.hit[v] = l; else delete st.hit[v]; } }
  for (const c in WIDE) st.ch[c] ??= [0, 0];
  // 2. Wikidata 登記的歌手頻道，每 30 天更新
  if (wikidata && !(DAY - (st.wd || 0) < 30)) { try { for (const c of await wikidata()) st.ch[c] ??= [0, 0]; st.wd = DAY; } catch (e) { console.log('Wikidata 頻道查詢失敗，明天再試', e.message); } }
  // 3. 搜尋還沒有官方頻道、缺最多影片的歌手
  const RULE = 3; if (st.rule !== RULE) { st.rule = RULE; for (const c in st.ch) st.ch[c] = [0, 0]; } // 規則改版時重讀所有頻道
  const has = new Set(Object.values(st.hit).flat()); for (const s of data.songs) if (s[14]) has.add(s[0]);
  let first = new Set(); try { first = new Set(JSON.parse(fs.readFileSync('yt-priority.json'))); } catch {}
  const need = new Map(); for (const s of data.songs) if (s[2] < 3 && !s[4] && !has.has(s[0])) for (const i of s[7].slice(0, 2)) { const o = need.get(i) || need.set(i, { n: 0, s }).get(i); o.n += (s[2] < 2 ? 1 : .4) * (first.has(data.anime[s[1]]?.[0]) ? 50 : 1); if ((s[13] || data.anime[s[1]]?.[4] || 0) > (o.s[13] || data.anime[o.s[1]]?.[4] || 0)) o.s = s; }
  const queue = [...need].filter(([i]) => !(DAY - (st.ask[data.people[i][0]] || 0) < 120)).sort((a, b) => b[1].n - a[1].n); let asked = 0, stop = false;
  for (const [i, o] of queue) {
    if (asked >= FIND || stop || out) break; const [n, r] = data.people[i], j = await api('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', regionCode: 'TW', maxResults: 25, q: `${n} ${o.s[5]}` }, true); if (!j) { stop = true; break; }
    asked++; st.ask[n] = DAY; for (const v of j.items || []) { const c = v.snippet.channelTitle; if ([n, r].some(x => x && official(x.replace(/[（(].*$/, ''), c))) st.ch[v.snippet.channelId] ??= [0, 0]; }
  }
  // 4. 讀官方頻道的影片清單：第一次最多 1,000 支，之後只看新的
  const found = new Map(), list = Object.entries(st.ch).filter(([, [t]]) => DAY - t >= 7 || !t).sort((a, b) => a[1][0] - b[1][0] || (b[0] in WIDE) - (a[0] in WIDE)); let scanned = 0; const read = [];
  await pool(list, 6, async ([c, [t]]) => {
    if (late() || units >= LIMIT - 400) return; let tok = '', ok = false; const mine = [];
    for (let p = 0; p < (c in WIDE ? t ? 10 : 400 : t ? 2 : 20); p++) { const j = await api('playlistItems', { part: 'snippet', playlistId: 'UU' + c.slice(2), maxResults: 50, ...(tok && { pageToken: tok }) }); if (!j) return; ok = true; for (const v of j.items || []) { const id = v.snippet.resourceId?.videoId, m = id && !(id in meta) ? match(v.snippet.title, v.snippet.videoOwnerChannelTitle || v.snippet.channelTitle) : []; if (m.length) { found.set(id, m); mine.push(id); } } tok = j.nextPageToken; if (!tok) break; }
    if (ok) { read.push([c, mine]); scanned++; }
  });
  // 5. 新找到的影片再確認能不能嵌入、台灣能不能看
  const d1 = await details([...found.keys()]); Object.assign(meta, d1.meta);
  for (const [id, l] of found) if (Array.isArray(meta[id]) && meta[id][2] >= 50 && meta[id][2] < 900) st.hit[id] = l;
  // 影片都確認完的頻道才算讀過；額度中途用完的，明天重讀
  for (const [c, l] of read) if (l.every(id => id in meta)) st.ch[c] = [DAY, 1];
  const ids = new Set(data.songs.map(s => s[0])); for (const v in st.hit) { st.hit[v] = st.hit[v].filter(s => ids.has(s)); if (!st.hit[v].length) delete st.hit[v]; }
  fs.writeFileSync(FILE, JSON.stringify(st));
  console.log(`YouTube：用了 ${units} 單位、搜尋 ${asked} 次；官方頻道 ${Object.keys(st.ch).length} 個，今天讀了 ${scanned} 個，還有 ${Math.max(0, list.length - scanned)} 個排隊；採用影片 ${Object.keys(st.hit).length} 支`);
  return { extra: hits(), meta, on: true };
}
