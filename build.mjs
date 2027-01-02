// 把抓回來的原始資料整理成網站用的 data.json
import { flat } from './readings.mjs';
export const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}\p{M}\u{E0100}-\u{E01EF}]+/gu, '');
const uniq = a => [...new Set(a.filter(Boolean))];
export const stripSeason = t => t.normalize('NFKC').replace(/\s*(第[\d一二三四五六七八九十]+(期|シリーズ|クール|シーズン)|(\d+(st|nd|rd|th) )?season ?\d*|シーズン ?\d+|\(tv\))\s*$/i, '').trim();

/* ---------- 維基語法 ---------- */
export const plain = s => s
  .replace(/\{\{(?:lang|Lang)\|[^|{}]*\|([^{}]*)\}\}/g, '$1').replace(/\{\{(?:読み仮名|ruby|Ruby|読み仮名 ruby不使用|補助漢字フォント|JIS2004フォント|CP932フォント|Vanchor|Anchors?)\|([^|{}]*)[^{}]*\}\}/gi, '$1')
  .replace(/\{\{[Hh]eart\|?[^{}]*\}\}/g, '♥').replace(/\{\{[^{}]*\}\}/g, '').replace(/\{\{[^{}]*$/g, '')
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\S+ ?([^\]]*)\]/g, '$1')
  .replace(/<br ?\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const INS = /挿入歌|劇中歌/;
// 讀出「歌 -」「作曲 -」等欄位
function credits(text) {
  const out = { p: [], c: [], l: [], m: [] };
  const key = { 歌唱者: 'p', 歌手: 'p', 作詞: 'l', 作曲: 'c', 編曲: 'm', 歌: 'p', 唄: 'p', うた: 'p', 歌唱: 'p', アーティスト: 'p', ボーカル: 'p', Vocal: 'p', vocal: 'p' };
  const re = /((?:作詞|作曲|編曲|歌唱者|歌唱|歌手|歌|唄|うた|アーティスト|ボーカル|[Vv]ocal)(?:[・、,／/&＆と](?:作詞|作曲|編曲|歌唱|歌|唄|うた|演奏|コーラス))*|(?:補作詞|作詞補佐?|日本語詞|訳詞|英語?詞|作曲補佐|弦編曲|(?:ストリングス?|ブラス|コーラス|ホーン|管弦?)\s*(?:編曲|アレンジ)|ナレーション|レーベル|発売元?|販売元?|プロデュース|演奏|コーラス|ラップ|振付))\s*(?:[-－–—―‐:：=＝]|は(?=[^、。]{1,25}(?:$|[、。])))\s*/g;
  const hit = [...text.matchAll(re)].filter(m => !/[ぁ-んァ-ヶ一-龠]$/.test(text.slice(0, m.index)) || /[）)」』、。]$/.test(text.slice(0, m.index)));
  hit.forEach((m, i) => {
    let v = text.slice(m.index + m[0].length, hit[i + 1]?.index ?? text.length);
    v = v.replace(/[（(]第[^）)]*話[^）)]*[）)]/g, '').replace(/\s*[\/／、,|｜）)]\s*$/, '').split(/。|※|「/)[0].trim();
    v = v.replace(/、?\s*(?:歌|演奏|コーラス)[・、]?(?:演奏|コーラス)?\s*[-－:：].*$/, '');
    const o = (v.match(/[（(]/g) || []).length - (v.match(/[）)]/g) || []).length; if (o > 0) v += /（/.test(v) ? '）' : ')'; else if (o < 0) v = v.replace(/[）)]$/, '');
    if (v.length > 70) v = v.replace(/[（(][^（）()]{20,}[)）]?/g, '').trim();
    if (!v || v.length > 70) return;
    const names = v.split(/(?:\s*[、，]\s*|\s+[&＆]\s+|\s*[\/／]\s*)(?![^（(]*[）)])/).map(x => x.trim()).filter(x => x && x.length < 50 && !/^(同上|不明|なし)$/.test(x));
    for (const k of m[1].split(/[・、,／\/&＆と]/)) if (key[k]) out[key[k]].push(...names);
  });
  return out;
}
// 人名清理：去掉集數、職稱等附註，丟掉不是人名的內容
export function cleanName(n) {
  n = n.replace(/\[\[|\]\]/g, '').replace(/[（(][^（）()]*(?:話|表記|紹介|使用|放送|まで|以降|編曲|発売|クレジット|名義|未発売|収録)[^（）()]*[)）]/g, '').replace(/※.*$/, '');
  for (let i = 0; i < 3; i++) n = n.replace(/^\s*(?:手話作詞|作詞作曲|作編曲|編曲者|編曲補|原詩|台詞|英語?訳?詞|(?:木管|金管|管弦|弦)編曲|[補弦]?作詞(?:補佐?)?|作曲(?:補佐)?|[補弦]?編曲|アレンジ|Cho(?:rus)?\.?(?=\s*[-－:])|Guitar(?=\s*[-－:])|補作詞|歌唱者?|歌手|(?:オリジナル)?アーティスト|日本語詞|訳詞|プロデュース|(?:ストリングス?|ブラス|コーラス|ホーン)\s*(?:編曲|アレンジ)|コーラス|ボーカル|演奏)(?:\s*[・･&＆\/／]\s*(?:補?作詞|作曲|編曲|プロデュース))*(?:\s*[-－–—:：・･]\s*|\s+|は(?=.{2,}))/, '');
  n = n.replace(/による(?:劇中歌|挿入歌|主題歌|テーマ.*|オープニング.*|エンディング.*)?$/, '');
  n = n.replace(/^[\s\-－–—:：・･、]+|[\s\-－–—:：・･、]+$/g, '').trim();
  return /^(?:ナレーション|レーベル|発売|販売|挿入話|colspan|rowspan|style)|^第?\d+話|^第\d+(?:期|話).*(?:使用|は)|^(?:作詞|作曲|編曲|歌|唄|同上|不明|なし|共に|同)+$|^(?:作詞|作曲|編曲)[・･]|^『.{8,}』|^(?:挿入|第.{1,6}[話期]|ラップ詞|歌は|歌唱メンバー|フィーチャリングアーティスト)|(?:では|として|で使用|が担当|も加わる|参加する)$|[{}|<>]{1}(?!.*[{}|<>].*ライト)|=\s*"/.test(n) ? '' : n;
}
const lead = l => l.match(/^[;:*#]*/)[0].length;
const ALL = /挿入歌|劇中歌|オープニング|エンディング|主題歌|イメージソング|テーマソング|キャラクターソング|劇伴|BGM|^OP|^ED|スタッフ|キャスト|音楽集|サウンドトラック|ゲーム|ドラマCD/;
// 標籤文字 → 0 片頭曲、1 片尾曲、2 劇中歌、null 其他、undefined 看不出來
const kind = t => { const o = /オープニング|^OP/.test(t), e = /エンディング|^ED/.test(t), i = INS.test(t); return o + e + i > 1 ? null : i ? 2 : o ? 0 : e ? 1 : ALL.test(t) ? null : undefined; };
const LINK = /[「『]'*\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/;
export const linkTargets = ex => ex.flatMap(b => b.slice(1)).flatMap(l => [...l.matchAll(new RegExp(LINK, 'g'))].map(m => m[1].trim()));
const titleOf = l => {
  let s = plain(l.replace(/^[;:*#\s]+/, ''));
  const pre = s.match(/^[^「『]{0,40}(?=[「『])/)?.[0] ?? '';
  // 引號前面只能是編號、集數或「挿入歌」這類標籤，否則是一般敘述
  if (pre && !/^(?:[\d０-９]+[.．、)]?\s*|[（(][^）)]*[）)]\s*|第[\d０-９]+(?:話|期|シリーズ|クール|シーズン)?[^ぁ-ん]{0,8}|(?:劇中)?(?:挿入歌|劇中歌)[^ぁ-ん]{0,16}|(?:前期|後期|新|初代|特別|TV版|最終)*(?:オープニング|エンディング|OP|ED)[^ぁ-ん]{0,20})+$/.test(pre)) return null;
  s = s.slice(pre.length);
  const m = s.match(/^[「『]((?:[^「」『』]|「[^」]*」|『[^』]*』)+)[」』]/);
  return m ? { t: m[1].trim(), rest: s.slice(m[0].length), pre, lk: l.match(LINK)?.[1].trim() || '' } : null;
};
export function parseSongs(ex) {
  const out = [];
  for (const [ctx0, ...L] of ex) {
    const ctx = plain(ctx0);
    if (/ドラマ|実写|特撮|ゲーム|舞台|ミュージカル|パチ|ラジオ|CD|関連商品|書籍|漫画/.test(ctx.replace(/アニメ[^>]*$/, ''))) continue;
    const isHead = /^=/.test(L[0]), base = lead(L[0]); let cur = null, sub = ctx, k = null, kd = 99;
    L.forEach((l, i) => {
      if (/^\s*([{|!]|$)/.test(l)) return;
      if (/^=/.test(l)) { const t = plain(l.replace(/=+/g, '')); const n = kind(t); if (n !== undefined) k = n; sub = ctx + ' ' + t; cur = null; return; }
      const t = titleOf(l), d = lead(l), body = plain(l.replace(/^[;:*#\s]+/, ''));
      if (!t) {
        if (body.length < 30 && !/作詞|作曲|歌\s*[-－:：]/.test(body)) { const n = kind(body); if (n !== undefined) { k = n; kd = d; cur = null; return; } if (/^第?[\d一二三四五六七八九十]+(期|シリーズ|シーズン)|劇場版/.test(body)) { sub = ctx + ' ' + body; cur = null; return; } }
        if (cur) { const c = credits(body); for (const f of 'pclm') if (!cur[f].length) cur[f] = c[f]; }
        return;
      }
      const n = kind(t.pre); let kk = n === undefined ? k : n;
      if (n !== undefined && d <= kd) { k = n; kd = d; }
      if (kk === null || kk === undefined) { cur = null; return; }
      if (cur && d > cur.d && /^:/.test(l) && (cur.p.length || cur.c.length) && !credits(t.rest).p.length) return; // 說明文字裡提到的其他曲名
      if (t.t.length > 60 || /^第.+話$/.test(t.t)) return;
      cur = { k: kk, t: t.t, lk: t.lk, d, sub, ...credits(t.rest) }; out.push(cur);
    });
  }
  const seen = new Set();
  return out.filter(s => { const n = s.k + norm(s.t); if (!norm(s.t) || seen.has(n)) return false; seen.add(n); return true; });
}
/* ---------- 用假名讀音核對「日文歌名」和「羅馬字歌名」是否同一首 ---------- */
const K = {}; 'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ゔvu'.split(' ').forEach(x => K[x[0]] = x.slice(1));
const roma = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/([きしちにひみりぎじびぴ])([ゃゅょ])/g, (_, a, b) => (K[a].replace(/i$/, '') + ({ ゃ: 'a', ゅ: 'u', ょ: 'o' })[b]).replace(/^(k|n|h|m|r|g|b|p)(?=[auo])/, '$1y')).replace(/[ぁ-ゖ]/g, c => K[c] || '');
const loose = s => s.replace(/[ōô]/g, 'o').replace(/[ūû]/g, 'u').replace(/ou|oo/g, 'o').replace(/uu/g, 'u').replace(/wo/g, 'o').replace(/[ー]/g, '');
// 回傳 0–1；null 表示沒有假名可以核對
export function readAs(jp, ro) {
  const r = loose(norm(ro)), parts = (jp.normalize('NFKC').match(/[ぁ-ゖ]{1,}|[a-zA-Z]{2,}/g) || []); let ok = 0, all = 0, at = 0;
  for (const p of parts) { let v = loose(/[a-z]/i.test(p) ? p.toLowerCase() : roma(p.replace(/っ/g, ''))); if (!v) continue; const vs = [v, v.replace(/ha$/, 'wa'), v.replace(/^ha/, 'wa'), v.replace(/he$/, 'e')]; const i = Math.min(...vs.map(x => r.indexOf(x, at)).filter(x => x >= 0)); all += v.length; if (i < 1e9) { ok += v.length; at = i + 1; } }
  return all >= 2 ? ok / all : null;
}

// 條目裡所有用引號標出的曲名，連同後面的說明；不要求標明是片頭或片尾
export function looseTitles(ex) {
  const out = [];
  for (const [ctx0, ...L] of ex) {
    if (/ドラマ|実写|特撮|舞台|ミュージカル|パチ|ラジオ|漫画|反響|評価/.test(plain(ctx0).replace(/アニメ[^>]*$/, ''))) continue;
    let cur = null, head = '';
    for (const l of L) {
      if (/^=/.test(l)) { head = plain(l.replace(/=+/g, '')); cur = null; continue; }
      const ruby = l.replace(/\{\{(?:ruby|読み仮名|読み仮名 ruby不使用|Vanchor)\|[^|{}]*\|([^|{}]*)[^{}]*\}\}/gi, '$1'), body = plain(l), rb = plain(ruby), m = [...body.matchAll(/「([^「」]{1,50})」/g)], r = [...rb.matchAll(/「([^「」]{1,50})」/g)];
      if (!m.length) { if (/^[;*#:]*\s*(?:第.{1,6}[期部]|オープニング|エンディング|OP|ED)/.test(body) && body.length < 30 && !/作詞|作曲|編曲|。|歌\s*[-－:：は]/.test(body)) { head = body; cur = null; } else if (cur) cur.forEach(c => c.txt += ' ' + body); continue; }
      const start = /^[;:*#\s]*[^「]{0,24}「/.test(body); const now = m.map((x, i) => ({ t: x[1].trim(), yomi: r.length === m.length && r[i][1] !== x[1] ? r[i][1] : body.slice(x.index + x[0].length).match(/^[（(]([ぁ-ゖァ-ヶー・\s]{2,40})[）)]/)?.[1] || '', txt: head + ' ' + body }));
      out.push(...now); if (start && m.length === 1) cur = now; else if (start) cur = null;
    }
  }
  return out;
}

/* ---------- YouTube 影片 ---------- */
export const videosIn = t => [...t.matchAll(/\{\{\s*YouTube(?: ?\|| *動画\|)\s*(?:id\s*=|1\s*=)?\s*([\w-]{11})\s*(?:\|([^{}]{0,200}))?\}\}/gi)].map(m => [m[1], (m[2] || '').slice(0, 120)]).slice(0, 12);
const ytId = u => u.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/)?.[1] || '';
export const NOT = /teaser|trailer|ティザー|トレーラー|トレーラ$|予告|クロスフェード|XFD|\bspot\b|メイキング|making|コメント|インタビュー|踊ってみた|弾いてみた|dance practice|instrumental|インスト|カラオケ|off ?vocal|medley|メドレー|記念PV|番宣|発売CM|スピンオフ|カバー|cover|\d{1,2} ?秒/i;
// f 完整版、m 官方 MV、t TV 版或短版、l 現場版、u 看不出來、n 不是這首歌的影片
export function videoClass(title, author = '') {
  const t = title.normalize('NFKC');
  if (NOT.test(t)) return 'n';
  if (/short|ショート|tv ?(size|サイズ|ver|edit)|ノンクレジット|ノンテロップ|creditless|\bNC ?(OP|ED)|第?\d+話|(OP|ED|オープニング|エンディング)(主題歌)?(映像|ムービー|アニメ)|(opening|ending) (movie|video|animation)|youtube edit|ワンコーラス|視聴|試聴|1番|挿入歌ver/i.test(t)) return 't';
  if (/\bfull\b|フル(サイズ|コーラス|バージョン|ver|尺)|完全版/i.test(t)) return 'f';
  if (/music ?video|(^|[^a-z])MV([^a-z]|$)|ミュージック・?ビデオ|music clip|official video|lyric|リリックビデオ|ビデオクリップ/i.test(t)) return 'm';
  if (/(?<!love )\blive\b|(?<!ラブ)ライブ(?!!|！)|FIRST TAKE|コンサート|tour\b|公演|festival|フェス(?!タ)|zepp|武道館|singalong|ROCK BONDZ|from \d{4}|from NHK|at the budokan/i.test(t.replace(/love ?live|ラブライブ/gi, '')) || author === 'THE FIRST TAKE') return 'l';
  return / - Topic$/.test(author) ? 'f' : 'u';
}
const RANK = 'fmutl';

/* ---------- 類型與改編來源 ---------- */
export const GENRES = [
  ['動作', /アクション|バトル|格闘/], ['冒險', /冒険|アドベンチャー(?!ゲーム)/], ['奇幻', /ファンタジー|ファンタジア/], ['異世界', /異世界|転生/], ['科幻', /SF|サイエンス|スペースオペラ|宇宙|サイバーパンク/],
  ['機甲', /(?<!自律)ロボット/], ['喜劇', /コメディ|ギャグ|ラブコメ/], ['戀愛', /恋愛|ロマン|ラブコメ|ラブストーリー|純愛/], ['日常', /日常|癒し/], ['校園', /学園|(高等学校|中学校|小学校|女子校|男子校|大学)を舞台/], ['青春', /青春/],
  ['懸疑推理', /ミステリ|推理|探偵|サスペンス|刑事|警察/], ['恐怖', /ホラー|怪談|ゾンビ/], ['妖怪／吸血鬼', /妖怪|吸血鬼|悪魔|霊を題材|伝奇/], ['魔法少女', /魔法少女|変身ヒロイン|戦闘美少女/], ['魔法', /魔法・呪術|魔女|魔法(?!少女)/], ['超能力', /超能力/],
  ['時空穿越', /タイムトラベル|タイムリープ|ループもの|パラレルワールド/], ['偶像', /アイドル/], ['音樂', /音楽|ロックを題材|バンド|アイドル/], ['運動', /スポーツ|野球|サッカー|バスケ|バレー|テニス|競馬|自転車|水泳|ボクシング|ゴルフ/], ['賽車', /カーレース|自動車|モータースポーツ/],
  ['歷史／時代劇', /歴史|時代劇|戦国|幕末|江戸/], ['戰爭／軍事', /戦争|ミリタリー|軍事|軍隊|戦記/], ['黑暗／反烏托邦', /ダーク|ディストピア|終末|デスゲーム|ポストアポカリプス/], ['美食', /料理|グルメ|食を題材/], ['動物', /動物|猫を|犬を/], ['百合', /百合/], ['BL', /ボーイズラブ/], ['後宮', /ハーレム/],
  ['少年向', /少年漫画|少年向け/], ['少女向', /少女漫画|少女向け|女児向け/], ['青年向', /青年漫画/], ['兒童向', /児童|子供向け|幼児|ファミリー向け/]
];
const TYPES = { m: ['Q21198342', 'Q8274', 'Q74262765'], n: ['Q104213567', 'Q747381', 'Q7725634', 'Q1667921', 'Q277759', 'Q8261', 'Q149537', 'Q49084', 'Q47461344'], g: ['Q7889', 'Q7058673', 'Q1066707', 'Q116634', 'Q60997816', 'Q111223304'] };
function sourceOf(base, pages) {
  const own = pages[0], cats = pages.flatMap(p => p.cats);
  const has = k => base.some(b => TYPES[k].includes(b));
  if (own?.cats.some(c => /オリジナル(テレビ|Web|劇場)?アニメ/.test(c)) && !has('m') && !has('n') && !has('g')) return 'o';
  for (const k of ['n', 'm', 'g']) if (has(k)) return k;
  if (cats.some(c => /オリジナル(テレビ|Web|劇場)?アニメ/.test(c))) return 'o';
  if (cats.some(c => /ライトノベルを原作とするアニメ|小説を原作とするアニメ|文庫のアニメ/.test(c))) return 'n';
  if (cats.some(c => /漫画を原作とするアニメ|漫画原作アニメ|コミックスのアニメ|コミックのアニメ/.test(c))) return 'm';
  if (cats.some(c => /ゲームを原作とするアニメ|ゲームのアニメ|テレビアニメ化されたアダルトゲーム/.test(c))) return 'g';
  for (const p of pages) {
    const f = p.info.map(i => i[0].toLowerCase()).filter(x => !/header|footer|other|radio/.test(x));
    if (f[0] === 'manga') return 'm'; if (f[0] === 'novel') return 'n'; if (f[0] === 'game') return 'g';
    if (/^(tvanime|ova|movie|ona|webanime)$/.test(f[0] || '')) { const o = p.info.find(i => /anime|ova|movie|ona/i.test(i[0]))?.[2] || ''; if (!/[『「]|漫画|小説|ゲーム/.test(o)) return 'o'; }
  }
  return '';
}

/* ---------- 從專輯名稱找出對應的動畫 ---------- */
const CJK = /[\u3040-\u30ff\u4e00-\u9fff]/;
function matcher(list) {
  const idx = new Map(); let max = 0;
  for (const x of list) for (const t of x.names) for (const v of new Set([t, stripSeason(t)])) { const k = norm(v); if (k.length < 2) continue; max = Math.max(max, k.length); idx.has(k) ? idx.get(k).push(x) : idx.set(k, [x]); }
  return (title, year) => {
    const s = title.normalize('NFKC'); let k = '';
    for (const m of s.matchAll(/[「『“"〈《【]([^」』”"〉》】]+)[」』”"〉》】]/g)) { k = [norm(m[1]), norm(stripSeason(m[1]))].find(v => idx.has(v)) || ''; if (k) break; }
    if (!k) { const h = norm(s.replace(/(オリジナル|original|サウンド|ost|o\.s\.t|music|音楽).*$/i, '').replace(/^(tv|テレビ)?アニメ(ーション)?/i, '')); if (idx.has(h)) k = h; }
    if (!k) { const n = norm(s); scan: for (let L = Math.min(n.length, max); L >= 3; L--) for (let i = 0; i + L <= n.length; i++) { const v = n.slice(i, i + L); if (idx.has(v) && L >= (CJK.test(v) ? 3 : 5)) { k = v; break scan; } } }
    if (!k) return null;
    const d = x => !year ? x.y : x.y <= year ? year - x.y : 50 + x.y - year;
    return idx.get(k).reduce((a, b) => d(b) < d(a) ? b : a);
  };
}

/* ---------- 中文作品名 ---------- */
const NUM = '零一二三四五六七八九十';
const KANA = /[\u3040-\u30ff]/, clean = s => (s || '').replace(/\s*[（(][^）)]*[）)]$/, '').trim();
// 日文名去掉開頭的系列名之後，把剩下的季數轉成中文；副標題查對照表，查不到回傳 null
function tailZh(rest, sub) {
  if (!rest.trim()) return '';
  const m = rest.match(/^\s*(?:第([\d一二三四五六七八九十]+)(?:期|シリーズ|シーズン)|(\d+)(?:st|nd|rd|th) season|season ?(\d+)|シーズン ?(\d+))\s*(.*)$/i);
  if (m) { const n = m[1] || m[2] || m[3] || m[4], t = tailZh(m[5], sub); return t === null ? null : ` 第${NUM[+n] || n}季${t && !/^\s/.test(t) ? ' ' : ''}${t}`; }
  const c = rest.match(/^\s*第(\d)クール$/); if (c) return ` 第${c[1]}部分`;
  const k = norm(rest); if (sub[k]) return ' ' + sub[k];
  return KANA.test(rest) ? null : rest;
}
function joinZh(J, base, z, sub) {
  const pre = J.match(/^(劇場版|映画|特別編集版|OVA)\s*[「『]?\s*/), j = pre ? J.slice(pre[0].length) : J, lead = pre ? (pre[1] === 'OVA' ? 'OVA ' : '劇場版 ') : '';
  for (const [x, h] of pre ? [[J, ''], [j, lead]] : [[J, '']]) {
    if (norm(x) === norm(base)) return h + z;
    if (!x.toLowerCase().startsWith(base.toLowerCase())) continue;
    const rest = x.slice(base.length).replace(/^[」』]/, '');
    const a = rest[0], b = base.at(-1), L = /\p{L}/u; if (L.test(a) && L.test(b) && CJK.test(a) === CJK.test(b) && a !== '第') continue;
    const t = tailZh(rest, sub); if (t !== null) return h + z + t;
  }
  return '';
}
export function zhName(jp, pages, zh, sub = {}) {
  const J = (jp || '').normalize('NFKC').trim();
  for (const p of pages) { const z = clean(zh[p]); if (!z || KANA.test(z)) continue; const base = clean(p).normalize('NFKC'), r = joinZh(J, base, z, sub); if (r) return r; if (norm(J).length > 3 && norm(base).startsWith(norm(J))) return z; }
  return '';
}
// 仍沒有中文名時，借用同系列作品的中文名
function borrowZh(animes, sub) {
  const ser = {}; for (const x of animes) for (const s of x.a.sr) (ser[s] ??= []).push(x);
  for (const x of animes) {
    if (x.zh || !KANA.test(x.jp) && !CJK.test(x.jp)) continue; const J = x.jp.normalize('NFKC').trim(); let best = ['', ''];
    for (const s of x.a.sr) for (const y of ser[s]) { if (!y.zh || y === x || y.lent) continue; const b = y.jp.normalize('NFKC').trim(); if (b.length > best[0].length) { const r = joinZh(J, b, y.zh, sub); if (r) best = [b, r]; } }
    if (best[1]) { x.zh = best[1]; x.lent = true; }
  }
}

/* ---------- 人工補充的歌曲（extra-songs.json）：資料來源沒收錄的作品 ---------- */
export function addExtra(themes, video, extra) {
  const all = new Map(themes.flatMap(([, l]) => l).map(a => [a.al, a])), who = l => (l || []).map(n => Array.isArray(n) ? [n[0], n[1] || '', ''] : [n, '', '']);
  for (const e of extra) {
    let a = all.get(e.al);
    if (!a) { a = { id: 'x' + e.al, a: e.romaji, n: e.native || '', e: e.english || '', sy: e.synonyms || [], se: e.season || '', mf: e.format || '', sr: e.series || [], al: e.al, mal: e.mal || 0, th: [] }; let y = themes.find(t => t[0] === e.year); if (!y) themes.push(y = [e.year, []]); y[1].push(a); all.set(e.al, a); }
    e.songs.forEach((s, i) => {
      if (a.th.some(t => [t.s, t.n].map(norm).some(n => n && [s.romaji, s.native].map(norm).includes(n)))) return; // 來源後來補上了就不重複
      const id = `x${e.al}-${s.type}${i + 1}`; a.th.push({ id, ty: s.type, q: s.no || 0, gr: '', s: s.romaji || s.native, n: s.native || '', p: who(s.singer), c: who(s.composer), l: who(s.lyrics), m: who(s.arranger) });
      if (s.youtube) video.yt[id] = ['https://www.youtube.com/watch?v=' + s.youtube];
    });
  }
}

/* ---------- 組合 ---------- */
// 「米津玄師」的讀音是不是「Kenshi Yonezu」：姓名順序可互換，日文名讀法多變，允許其中一邊不完全相同
const nameLike = (kana, ro) => { const w = ro.split(/\s+/).map(flat).filter(Boolean), r = flat(kana); if (w.length < 2 || !r) return false; return [w, [...w].reverse()].some(z => { const j = z.join(''); return r === j || (j.length > 6 && near(r, j) >= .85); }); };
function near(a, b) { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return 1 - p[b.length] / Math.max(a.length, b.length); }
export function build({ names = { title: {}, sub: {} }, themes, wd, wiki, video = { mv: {}, redir: {}, yt: {} }, toTW = s => s, date, reader, titleFix = {}, peopleJa = {} }) {
  const over = Object.fromEntries(Object.entries(names.title).map(([k, v]) => [norm(k), v])), bases = Object.entries(names.title).map(([k, v]) => [k.normalize('NFKC'), v]).sort((a, b) => b[0].length - a[0].length);
  const byDict = jp => { const J = (jp || '').normalize('NFKC').trim(); if (over[norm(J)]) return over[norm(J)]; for (const [k, v] of bases) { const r = J.length > k.length && joinZh(J, k, v, subs); if (r) return r; } return ''; };
  const subs = Object.fromEntries(Object.entries(names.sub).map(([k, v]) => [norm(k), v]));
  const block = new Set(wd.block), animes = [], songs = [], people = [], pid = new Map();
  const P = (n, r = '') => { n = cleanName(n); const k = norm(n); if (!k) return -1; if (!pid.has(k)) { pid.set(k, people.length); people.push([n, r]); } const i = pid.get(k); if (r && !people[i][1]) people[i][1] = r; return i; };
  const PP = l => uniq(l.map(x => Array.isArray(x) ? P(x[0], x[1]) + 1 : P(x) + 1)).map(i => i - 1);
  const go = t => { for (let i = 0; i < 4 && wiki.redir[t]; i++) t = wiki.redir[t]; return wiki.pages[t] ? t : ''; };
  const byPage = new Map(), bad = [];
  for (const [y, list] of themes) for (const a of list) {
    const w = wd.lab[a.mal] || { ja: '', zh: '', p: [] };
    const jp = a.n || w.ja, x = { y, a, names: uniq([a.a, a.n, a.e, w.ja]) };
    if (block.has(a.al)) { bad.push(x); continue; }
    // 用作品名直接找條目時，優先找「(アニメ)」「(漫画)」，並排除同名但無關的條目
    const isWork = k => k && wiki.pages[k].cats.some(c => /アニメ|漫画|ライトノベル|コンピュータゲーム|ゲームソフト|小説/.test(c)) ? k : '';
    const byName = jp ? uniq([jp, stripSeason(jp)]).flatMap(n => [n + ' (アニメ)', n, n + ' (漫画)']).map(go).map(isWork) : [];
    // 條目順序：作品自己的條目 → 名稱最像的 → 系列總覽；放送時段、節目條目（例如「衛星アニメ劇場」）不採用
    const J = norm(jp), K = norm(stripSeason(jp || '')), near1 = k => { const b = norm(k.replace(/ \(.*\)$/, '')); return (w.own && k === go(w.own) && !/一覧$/.test(k) ? 8 : 0) + (b === J || b === K ? 5 : J.includes(b) || K && b.includes(K) ? 3 : 0) - (/一覧$|シリーズ$/.test(k) ? 2 : 0); };
    const slotPage = k => wiki.pages[k].cats.some(c => /放送枠|アニメ枠|帯番組|情報番組|バラエティ番組|深夜テレビ番組|BS2の番組/.test(c)) && near1(k) < 3;
    const t = uniq([...w.p.map(go), ...byName]).filter(k => !slotPage(k)).map((k, i) => [k, i, near1(k)]).sort((a, b) => b[2] - a[2] || a[1] - b[1]).map(z => z[0]);
    const pages = t.map(k => wiki.pages[k]);
    if (pages.some(p => p.cats.some(c => /^(アダルトアニメ|成人向けアニメ)/.test(c)))) { bad.push(x); continue; }
    const txt = pages.slice(0, 2).flatMap(p => [...p.cats.filter(c => /アニメ|漫画$/.test(c) && !/レーベル|文庫|コミックス/.test(c)), ...p.info.map(i => plain(i[3]))]).join('|');
    const pz = byDict(jp) || zhName(jp, t, wiki.zh || {}, subs); let zh = pz ? toTW(pz) : w.zh && !/[\u3040-\u30ff]/.test(w.zh) && CJK.test(w.zh) ? toTW(w.zh).replace(/\s*第一季$/, '') : ''; if (norm(zh) === norm(jp)) zh = '';
    Object.assign(x, { i: animes.length, jp: jp || a.a, zh, src: sourceOf(wd.base[a.mal] || [], pages), g: GENRES.flatMap(([, re], i) => re.test(txt) ? [i] : []), pg: t[0] || '', zp: t.map(k => (wiki.zhPage || wiki.zh || {})[k]).find(Boolean) || '' });
    for (const k of t) byPage.has(k) ? byPage.get(k).push(x) : byPage.set(k, [x]);
    animes.push(x);
  }
  // 沒有條目或只有系列總覽時，沿用同系列、名稱包含在內的作品條目
  { const sr = {}; for (const x of animes) for (const k of x.a.sr) (sr[k] ??= []).push(x); const base = k => norm(k.replace(/ \(.*\)$/, '')), old = new Map(animes.map(x => [x, x.pg]));
    for (const x of animes) if (!x.pg || /一覧$|シリーズ$/.test(x.pg)) { const J = norm(x.jp), c = uniq(x.a.sr.flatMap(k => sr[k]).map(z => old.get(z))).filter(k => k && !/一覧$|シリーズ$/.test(k) && base(k).length > 3 && J.startsWith(base(k))).sort((a, b) => base(b).length - base(a).length)[0]; if (c) { if (!x.pg || !x.zp) x.zp ||= (wiki.zhPage || wiki.zh || {})[c] || ''; x.pg = c; } } }
  // 原作和動畫在中文維基分成兩個條目時，改連動畫的條目
  for (const x of animes) { const m = (x.a.mf === 'MOVIE' && wiki.zhMovie?.[x.pg]) || wiki.zhAnime?.[x.pg]; if (!m) continue; x.zp = m[0]; if (/アニメ/.test(m[1]) && m[1].startsWith(x.pg)) x.pg = m[1]; }
  borrowZh(animes, subs);
  // 同系列作品互相補上來源與類型
  const ser = {}; for (const x of animes) for (const s of x.a.sr) (ser[s] ??= []).push(x);
  for (const l of Object.values(ser)) {
    const c = {}; for (const x of l) if (x.src) c[x.src] = (c[x.src] || 0) + 1;
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0], g = l.find(x => x.g.length)?.g || [];
    for (const x of l) { x.src ||= top || ''; if (!x.g.length) x.g = g; }
  }
  const have = new Set();
  for (const x of animes) for (const t of x.a.th) {
    if (!t.s && !t.n) continue;
    have.add(t.ty + x.i + '|' + norm(t.n || t.s)); have.add(t.ty + x.i + '|' + norm(t.s));
    songs.push(['t' + t.id, x.i, { OP: 0, ED: 1, IN: 2 }[t.ty], t.q, t.gr, t.n || t.s, t.n && t.n !== t.s ? t.s : '', PP(t.p), uniq(t.p.map(p => p[2])).join('、'), PP(t.c), PP(t.l), PP(t.m), '', 0]);
  }
  // 維基百科的表格：日文歌名、歌手，以及資料來源沒收錄的片頭片尾曲
  const sure = new Set(); let added = 0, named = 0;
  if (reader) {
    const mine = new Map(); for (const s of songs) (mine.get(s[1]) || mine.set(s[1], []).get(s[1])).push(s);
    const split = v => plain(v.replace(/<br ?\/?>/gi, '、')).replace(/\[\[|\]\]/g, '').replace(/[、,]\s*(?=[（(])/g, '').replace(/[［］\[\]]/g, '').split(/\s*[、，]\s*/).map(x => x.trim()).filter(x => x && x.length < 60 && !/^[-ー―–—]$|^(同上|不明|なし)$/.test(x));
    for (const [pg, l] of byPage) {
      const rows = (wiki.pages[pg].tb || []).map(([no, t, p, ly, c, m, ctx]) => {
        const part = plain(ctx).split(' > ').reverse(); let k; for (const x of part) { k = kind(x); if (k !== undefined) break; }
        let ti = plain(t.replace(/<br[\s\S]*$/i, '')).replace(/\[\[|\]\]/g, '').trim(); ti = ti.match(/^[「『](.+)[」』]$/)?.[1] || ti; return { no, k, t: ti, p: split(p), l: split(ly), c: split(c), m: split(m), ctx: plain(ctx), raw: t };
      }).filter(r => [0, 1, 2].includes(r.k) && r.t && r.t.length < 70 && !/ドラマ|実写|特撮|ゲーム|舞台|ラジオ|CD|シングル|アルバム|サウンドトラック|漫画|海外|韓国|英語版|吹替/.test(r.ctx));
      if (!rows.length) continue;
      const tv = l.filter(x => ['TV', 'ONA', 'TV_SHORT'].includes(x.a.mf)).sort((a, b) => a.y - b.y), all = l.flatMap(x => mine.get(x.i) || []), used = new Set(), left = [];
      const who = (s, r) => { const n = norm(r.p.join('|')); return s[7].some(i => people[i].some(q => norm(q).length > 1 && n.includes(norm(q)))) || s[7].some(i => !CJK.test(people[i][0]) && r.p.some(q => CJK.test(q) && nameLike(reader.read(q), people[i][0]))); };
      const like = (s, r) => { if ([s[5], s[6]].some(z => z && norm(z) === norm(r.t))) return 1; if (s[6] && CJK.test(s[5]) && CJK.test(r.t)) return 0; const v = reader.same(r.t, s[6] || s[5]); if (r.no && s[3] === r.no && norm(s[5]).length > 3 && norm(r.t).startsWith(norm(s[5]))) return .95; return Math.max(v.full, v.bone * .95); };
      // 先配對現有的歌：歌名讀音相符；或編號相同且歌手相符（或原本沒有歌手）
      const pairs = []; for (const r of rows) for (const s of all) { if (s[2] !== r.k && !(r.k < 2 && s[2] < 2)) continue; const v = like(s, r), w = who(s, r), num = r.no && s[3] === r.no && s[2] === r.k; const n = v >= .88 ? 2 + v + (num ? .5 : 0) + (w ? .5 : 0) : v >= .6 && (w || num) ? 1 + v + (num ? .5 : 0) + (w ? .3 : 0) : num && tv.length === 1 && v >= .35 && (w || !s[7].length) ? 1 : num && w && tv.length === 1 ? .9 : 0; if (n) pairs.push([n + (s[2] === r.k ? .1 : 0), r, s]); }
      pairs.sort((a, b) => b[0] - a[0]);
      const give = (s, r) => { if (!s[6] && !CJK.test(s[5]) && CJK.test(r.t)) { s[6] = s[5]; s[5] = r.t; named++; } sure.add(s); if (!s[7].length && r.p.length) s[7] = PP(r.p); if (!s[9].length) s[9] = PP(r.c); if (!s[10].length) s[10] = PP(r.l); if (!s[11].length) s[11] = PP(r.m); };
      for (const [, r, s] of pairs) { if (used.has(s) || (r.hit && norm(r.hit[5]) !== norm(s[5]) && norm(r.hit[6]) !== norm(s[6] || s[5]))) continue; used.add(s); r.hit = s; give(s, r); }
      // 沒有對應的片頭片尾：能確定是哪一部才新增
      for (const r of rows) {
        if (r.hit || r.k === 2 && /劇場版|映画/.test(r.ctx)) continue;
        const n = +(r.ctx.normalize('NFKC').match(/第(\d)(期|シリーズ|シーズン)/)?.[1] || 0), mv = l.filter(x => x.a.mf === 'MOVIE'), x = /劇場版|映画|OVA|OAD/.test(r.ctx) ? null : n ? tv[n - 1] : tv.length === 1 ? tv[0] : null;
        const twin = x && all.find(s => s[1] === x.i && (norm(s[5]) === norm(r.t) || norm(s[6]) === norm(r.t)));
        if (!x || twin && !(r.k < 2 && r.no && r.p.length && (twin[2] !== r.k || twin[3] !== r.no) && twin[7].length && !who(twin, r))) continue;
        if (r.k < 2 && (!r.p.length || all.some(s => s[1] === x.i && s[2] === r.k && !used.has(s) && (!r.no || s[3] === r.no)))) { left.push(r); continue; } // 可能是同一首但對不上，不重複新增
        const s = ['w' + norm(pg).slice(0, 30) + '-' + norm(r.t) + ['-op', '-ed', ''][r.k] + (twin ? r.no : ''), x.i, r.k, r.k < 2 ? r.no : 0, '', r.t, '', PP(r.p), '', PP(r.c), PP(r.l), PP(r.m), pg, 0];
        if (songs.some(z => z[0] === s[0])) continue; songs.push(s); all.push(s); sure.add(s); added++; if (r.k === 2) have.add('IN' + x.i + '|' + norm(r.t)); r.hit = s;
      }
    }
  }
  // Wikidata 的日英歌名對照
  const dict = new Map(); for (const [ja, en, ps] of wd.titles || []) { const k = norm(en); dict.has(k) ? dict.get(k).push([ja, ps]) : dict.set(k, [[ja, ps]]); }
  for (const s of songs) { if (s[6] || CJK.test(s[5]) || sure.has(s)) continue; const l = dict.get(norm(s[5])); if (!l) continue; const me = new Set(s[7].flatMap(i => people[i].map(norm)).filter(Boolean)); const h = l.find(([, ps]) => ps.split('|').some(p => p && me.has(norm(p)))) || (!me.size && l.length === 1 && norm(s[5]).length > 9 ? l[0] : null); if (h) { s[6] = s[5]; s[5] = h[0]; named++; } }
  // 維基百科：補日文歌名與作詞作曲，並加入劇中歌
  let wikiN = 0;
  const byAnime = new Map(); for (const s of songs) byAnime.has(s[1]) ? byAnime.get(s[1]).push(s) : byAnime.set(s[1], [s]);
  const nmOf = l => new Set(l.flatMap(i => people[i].map(norm)).filter(Boolean));
  const cand = new Map(), add = (s, id, label, sure) => { const l = cand.get(s) || cand.set(s, []).get(s); if (id && !l.some(c => c.id === id)) l.push({ id, label, sure }); };
  const watch = (s, w) => { if (!w.lk) return; let p = w.lk; for (let i = 0; i < 3 && video.redir[p]; i++) p = video.redir[p]; const k = norm(w.t); for (const [id, l] of video.mv[p] || []) if (!NOT.test(l) && norm(plain(l)).includes(k)) add(s, id, l); };
  for (const s of songs) { for (const u of video.yt[s[0].slice(1)] || []) add(s, ytId(u), '', true); for (const id of video.extra?.[s[0]] || []) add(s, id, '', true); }
  const fill = (s, w) => { watch(s, w); if (!s[6] && CJK.test(w.t) && !CJK.test(s[5]) && !sure.has(s)) { s[6] = s[5]; s[5] = w.t; named++; } if (!s[7].length) s[7] = PP(w.p); if (!s[9].length) s[9] = PP(w.c); if (!s[10].length) s[10] = PP(w.l); if (!s[11].length) s[11] = PP(w.m); };
  for (const [pg, l] of byPage) {
    const W = parseSongs(wiki.pages[pg].ex);
    for (const k of [0, 1]) {
      const left = l.flatMap(x => byAnime.get(x.i) || []).filter(s => s[2] === k), c = W.filter(w => w.k === k).map(w => ({ ...w, who: new Set(w.p.flatMap(n => [n, ...n.split(/[（()）]|CV[.:．：]?|feat\.?|starring/i)]).map(norm).filter(x => x.length > 1)) }));
      const score = (s, w) => {
        if (norm(s[5]) === norm(w.t) || norm(s[6]) === norm(w.t)) return 3;
        if (s[6]) return 0; // 已有日文歌名又不相同
        const jp = CJK.test(w.t), v = jp ? readAs(w.t, s[5]) : 0; if (!jp || (v !== null && v < .75)) return 0;
        const m = nmOf(s[7]), same = [...w.who].some(n => m.has(n));
        const only = same && c.filter(z => [...z.who].some(n => m.has(n))).length === 1 && left.filter(z => [...w.who].some(n => nmOf(z[7]).has(n))).length === 1;
        const sure = v !== null && (w.t.match(/[ぁ-ゖァ-ヶ]/g) || []).length + (w.t.match(/[a-z]{2,}/gi) || []).join('').length >= 4;
        return sure ? 1.5 + (same ? 1 : 0) + Math.min(.4, norm(w.t).length / 50) : only ? 1.2 : 0;
      };
      const pairs = left.flatMap(s => c.map(w => [score(s, w), s, w])).filter(p => p[0] > 0).sort((a, b) => b[0] - a[0]), used = new Map();
      for (const [v, s, w] of pairs) { if (used.has(s) || (v < 3 && [...used.values()].some(u => u === w) && !left.some(z => used.get(z) === w && norm(z[6]) === norm(s[5])))) continue; used.set(s, w); fill(s, w); }
    }
    const tv = l.filter(x => x.a.mf === 'TV').sort((a, b) => a.y - b.y), mv = l.filter(x => x.a.mf === 'MOVIE').sort((a, b) => a.y - b.y), all = [...l].sort((a, b) => a.y - b.y);
    for (const s of W.filter(w => w.k === 2)) {
      const n = +(s.sub.normalize('NFKC').match(/第(\d)(期|シリーズ|シーズン)/)?.[1] || 0);
      const x = (/劇場版|映画/.test(s.sub) && mv[0]) || (n && tv[n - 1]) || tv[0] || all[0];
      if (l.some(z => have.has('IN' + z.i + '|' + norm(s.t)))) continue;
      have.add('IN' + x.i + '|' + norm(s.t)); wikiN++;
      songs.push(['w' + norm(pg).slice(0, 30) + '-' + norm(s.t), x.i, 2, 0, '', s.t, '', PP(s.p), '', PP(s.c), PP(s.l), PP(s.m), pg, 0]); watch(songs.at(-1), s);
    }
  }
  // 仍是羅馬字的歌名：用讀音在作品條目裡找出日文原名，對得上才換
  const fixes = []; if (reader) {
    const pagesOf = new Map(); for (const [pg, l] of byPage) for (const x of l) (pagesOf.get(x) || pagesOf.set(x, []).get(x)).push(pg);
    const T = new Map(), titles = pg => T.get(pg) || T.set(pg, looseTitles(wiki.pages[pg].ex)).get(pg), rd = new Map(), readTxt = t => rd.get(t) ?? rd.set(t, flat(reader.read(t.slice(0, 400)))).get(t);
    const byWho = (s, c) => { const n = norm(c.txt); return s[7].some(i => { const [a, b] = people[i]; if (norm(a).length > 1 && n.includes(norm(a)) || b && norm(b).length > 2 && n.includes(norm(b))) return true; if (CJK.test(a)) return false; const w = (b || a).split(/\s+/).map(flat), r = readTxt(c.txt); return w.join('').length > 5 && (r.includes(w.join('')) || r.includes([...w].reverse().join(''))); }); };
    // 版本註記（ver.、Arrange…）不參與比對，配到後再補回去；編號不同就不是同一首
    const cut = t => { const m = t.match(/\s*(?:[(（〜~～-]\s*[^()（）〜~～]*(?:\bver\b|version|arrange|acoustic|\bmix\b|\bedit\b)[^()（）〜~～]*[)）〜~～-]?)\s*$/i); return m && m.index > 1 ? [t.slice(0, m.index), m[0].trim()] : [t, '']; };
    const lack = (a, b) => { const w = flat(reader.read(a)), z = flat(b); return !(w.includes(z) || z.includes(w)); };
    const numb = t => (t.normalize('NFKC').match(/\d+|\b[IVX]{1,4}\b|(?<![a-z])[IVX]{2,4}(?![a-z])/g) || []).join();
    const strip = t => norm(t.replace(/[（(][^（()）]*[)）]/g, '')), got = [];
    for (const s of songs) {
      if (s[2] === 3 || sure.has(s) || s[0][0] !== 't' || CJK.test(s[5]) || CJK.test(s[6])) continue; const x = animes[s[1]], [ro, ver] = cut(s[5].normalize('NFKC')), fx = titleFix[s[5] + '｜' + x.jp];
      if (fx !== undefined) { if (fx) { s[6] = s[5]; s[5] = fx; named++; } continue; } const sing = new Set(nmOf(s[7]));
      const own = (pagesOf.get(x) || []), kin = uniq(x.a.sr.flatMap(k => ser[k]).flatMap(z => pagesOf.get(z) || [])).filter(p => !own.includes(p)).slice(0, 12); let best = null;
      for (const [far, L] of [[0, own], [1, kin]]) {
        if (best) break; const C = L.flatMap(titles); if (C.some(c => strip(c.t) === norm(ro) || norm(c.t) === norm(s[5]))) { best = null; break; } // 原名就是英文
        for (const c of C) {
          const [ct, cv] = cut(c.t); if (!CJK.test(ct) || sing.has(norm(c.t)) || cv && ver && norm(cv) !== norm(ver) && lack(cv, ver)) continue; const a = numb(ro), b = numb(ct); if (a && b && a !== b) continue; const v = reader.same(c.yomi || ct, ro), w = c.yomi ? reader.same(ct, ro) : v, full = Math.max(v.full, w.full), bone = Math.max(v.bone, w.bone);
          if (full < .4 && bone < .7) continue; const who = byWho(s, c), op = /オープニング|OP/.test(c.txt), ed = /エンディング|ED/.test(c.txt), ty = s[2] === 0 ? op : ed, wrong = s[2] === 0 ? ed && !op : op && !ed;
          const ok = full >= .999 && v.len >= 4 || full >= .88 && v.len >= 8 && (!far || who) || who && (full >= .7 || bone >= .8 && full >= .45) || who && !far && ty && !wrong && full >= .5;
          if (!ok) continue; const n = Math.max(full, bone * .9) + (who ? .3 : 0) + (ty ? .1 : 0) - (wrong ? .1 : 0); if (!best || n > best.n) best = { n: n + (!!cv === !!ver ? .01 : 0), t: ver && !cv ? ct + ' ' + ver : !ver && cv ? ct : c.t, full, bone, who, far };
        }
      }
      if (best) got.push([s, best, x]);
    }
    // 同一部作品裡，一個日文歌名只給最像的那首
    const top = new Map(); for (const [s, b] of got) { const k = s[1] + '|' + norm(b.t), o = top.get(k); if (!o || b.n > o[1].n) top.set(k, [s, b]); }
    for (const [s, best, x] of got) {
      if (flat(top.get(s[1] + '|' + norm(best.t))[0][5]) !== flat(s[5])) continue;
      { s[6] = s[5]; s[5] = best.t; named++; fixes.push([s[6], best.t, +best.full.toFixed(2), +best.bone.toFixed(2), +best.who, best.far, x.jp]); }
    }
    // 同一位歌手的同一首歌用在別部作品時，一併補上
    const known = new Map(); for (const s of songs) if (s[6] && CJK.test(s[5]) && s[7].length) known.set(s[7].join() + '|' + flat(s[6]), s[5]);
    for (const s of songs) if (!s[6] && !CJK.test(s[5]) && s[7].length && s[0][0] === 't') { const k = known.get(s[7].join() + '|' + flat(s[5])); if (k && flat(s[5]).length > 3) { s[6] = s[5]; s[5] = k; named++; fixes.push([s[6], k, 1, 1, 1, 2, animes[s[1]].jp]); } }
  }
  // 沒有歌手或作曲的歌：歌名在作品條目裡找得到時，讀後面寫的「歌 - 」「作曲 - 」
  let sung = 0; if (reader) {
    const of = new Map(); for (const [pg, l] of byPage) for (const x of l) (of.get(x) || of.set(x, []).get(x)).push(pg);
    const cache = new Map(), list = pg => cache.get(pg) || cache.set(pg, looseTitles(wiki.pages[pg].ex).map(c => { const i = c.txt.indexOf('「' + c.t + '」'), tail = (i < 0 ? c.txt : c.txt.slice(i + c.t.length + 2)).slice(0, 320).replace(/(作詞|作曲|編曲|歌唱者?|歌手|歌|唄|うた|アーティスト|ボーカル)\s+[:：]\s*/g, '$1：').replace(/(?:^|\s)[;:*#]{1,5}\s*/g, ' 。 '), r = credits(tail.replace(/。(?=(?:作詞|作曲|編曲|歌))/g, ' / ')); if (!r.p.length) { const m = tail.match(/^[\s。]*(?:[（(][^）)]*[）)])?[\s。]*(?:歌手は)?([^。「」、：:]{2,40}?)(?:による|が歌う|が歌唱|の歌唱)/); if (m && !/^(?:本作|同|劇中|作中|アニメ|テレビ|第)/.test(m[1])) r.p = [m[1]]; } return { ...c, r, k: norm(c.t) }; }).filter(c => c.r.p.length || c.r.c.length)).get(pg);
    const good = l => l.map(n => n.replace(/&#\d+;/g, '').replace(/による.*$|の(?:作詞|作曲|編曲|音楽|歌唱|楽曲).*$|(?:作詞|作曲|編曲).*$/, '').replace(/[（(].{28,}$/, '').trim()).filter(n => n.length < 45 && !/である|した|され|いる|ため|では|により|によって|として|について|上記|話数|または|が(?:参加|担当|歌)|メンバーは|[詞曲歌]は|収録|使用|のうち|通り|劇中|まで|以降|兼任|および|も加わる|バージョン$|[。？?]$|^[をはがにのでと*＊]|^\d+$|^第\d/.test(n));
    for (const s of songs) {
      if (s[2] === 3 || s[7].length && s[9].length) continue; const x = animes[s[1]], own = of.get(x) || [], kin = uniq(x.a.sr.flatMap(k => ser[k]).flatMap(z => of.get(z) || [])).filter(p => !own.includes(p)).slice(0, 12), K = [s[5], s[6]].filter(Boolean).map(norm);
      let hit = null; for (const L of [own, kin]) { const C = L.flatMap(list); hit = C.find(c => K.includes(c.k) && c.r.p.length) || C.find(c => K.includes(c.k)) || (s[6] || CJK.test(s[5]) ? null : C.find(c => c.r.p.length && norm(s[5]).length > 5 && reader.same(c.t, s[5]).full >= .95)); if (hit) break; }
      if (!hit) continue; if (!s[7].length && hit.r.p.length) { s[7] = PP(good(hit.r.p)); if (s[7].length) sung++; } if (!s[9].length) s[9] = PP(good(hit.r.c)); if (!s[10].length) s[10] = PP(good(hit.r.l)); if (!s[11].length) s[11] = PP(good(hit.r.m));
    }
    // 同系列作品裡同名的歌已有歌手時沿用
    const seen = new Map(); for (const s of songs) if (s[7].length && s[2] < 3) for (const k of animes[s[1]].a.sr) for (const t of [s[5], s[6]]) if (t && norm(t).length > 3) { const id = k + '|' + norm(t), o = seen.get(id); seen.set(id, o === undefined || o && o.join() === s[7].join() ? s[7] : null); }
    for (const s of songs) if (!s[7].length && s[2] < 3) for (const k of animes[s[1]].a.sr) { const o = [s[5], s[6]].map(t => t && seen.get(k + '|' + norm(t))).find(Boolean); if (o) { s[7] = [...o]; sung++; break; } }
  }
  // 歌手、作曲等只有羅馬字的，用維基百科裡寫的日文名補上
  let renamed = 0; const near2 = [];
  // 先用 Wikidata 的日文名合併：Kenshi Yonezu ＝ 米津玄師。同名的人有好幾位時，只採用本站已經出現過的那位
  const swap = (i, n, ro) => { const j = pid.get(norm(n)); if (j !== undefined && j !== i) { for (const s of songs) for (const f of [7, 9, 10, 11]) if (s[f].includes(i)) s[f] = [...new Set(s[f].map(z => z === i ? j : z))]; if (!people[j][1]) people[j][1] = ro; return j; } people[i] = [n, ro]; pid.set(norm(n), i); return i; }, zhOf = new Map();
  if (reader) people.slice().forEach((p, i) => {
    let c = peopleJa[p[0]]; if (!c?.length || CJK.test(p[0]) || p[1]) return; const w = p[0].split(/\s+/).map(flat), like = n => { const r = flat(reader.read(n.replace(/\s/g, ''))); return Math.max(near(r, w.join('')), near(r, [...w].reverse().join(''))); };
    c = c.filter(([n, , main]) => main || like(n) >= .7); if (c.length > 1) c = c.filter(([n]) => pid.has(norm(n))); if (c.length !== 1) return; const [n, zh] = c[0], foreign = /^[\u30a0-\u30ff・＝=\s]+$/.test(n);
    if (foreign) { zhOf.set(i, [n, zh].filter(Boolean).join(' ')); return; } const j = swap(i, n, p[0]); if (zh && norm(toTW(zh)) !== norm(n)) zhOf.set(j, toTW(zh)); renamed++;
  });
  if (reader) {
    const pool = new Map(), near1 = new Map(), put = (n, pg) => { n = n.replace(/\[\[|\]\]/g, '').replace(/[（(].*$/, '').trim(); if (!/^[\u3040-\u30ff\u4e00-\u9fff々ヶ・ ]{2,14}$/.test(n)) return; const k = flat(reader.read(n.replace(/\s/g, ''))); if (k.length > 4) { (near1.get(pg) || near1.set(pg, new Map()).get(pg)).set(n, k); } if (k.length > 4) (pool.get(k) || pool.set(k, new Map()).get(k)).set(n, (pool.get(k).get(n) || 0) + 1); };
    for (const [pg] of byPage) { const P = wiki.pages[pg]; for (const w of parseSongs(P.ex)) for (const n of [...w.p, ...w.c, ...w.l, ...w.m]) put(n, pg); for (const r of P.tb || []) for (const c of r.slice(2, 6)) for (const n of plain(c.replace(/<br ?\/?>/gi, '、')).split(/[、，\/／]/)) put(n, pg); }
    people.forEach((p, i) => { if (!p || CJK.test(p[0]) || p[1]) return; const w = p[0].split(/\s+/).map(flat); if (w.length !== 2 || w.some(x => x.length < 2)) return; for (const k of [w[1] + w[0], w[0] + w[1]]) { const c = pool.get(k); if (!c) continue; const t = [...c].sort((a, b) => b[1] - a[1]); if (t.length > 1 && t[0][1] < t[1][1] * 2) continue; const j = pid.get(norm(t[0][0])); if (j !== undefined && j !== i) { for (const s of songs) for (const f of [7, 9, 10, 11]) s[f] = [...new Set(s[f].map(z => z === i ? j : z))]; if (!people[j][1]) people[j][1] = p[0]; } else { people[i] = [t[0][0], p[0]]; pid.set(norm(t[0][0]), i); } renamed++; break; } });
    // 讀音不規則的名字（例如米津玄師）：只在同一部作品的條目裡找最接近的
    const pgs = new Map(); for (const [pg, l] of byPage) for (const x of l) (pgs.get(x.i) || pgs.set(x.i, []).get(x.i)).push(pg);
    const vote = new Map(); for (const s of songs) for (const i of new Set([...s[7], ...s[9], ...s[10], ...s[11]])) { const p = people[i]; if (CJK.test(p[0]) || p[1]) continue; const w = p[0].split(/\s+/).map(flat); if (w.length !== 2 || w.join('').length < 8) continue; for (const pg of pgs.get(s[1]) || []) for (const [n, k] of near1.get(pg) || []) { const v = Math.max(near(k, w[1] + w[0]), near(k, w[0] + w[1])); if (v >= .78) { const m = vote.get(i) || vote.set(i, new Map()).get(i); m.set(n, Math.max(m.get(n) || 0, v)); } } }
    for (const [i, m] of vote) { const t = [...m].sort((a, b) => b[1] - a[1]); if (t.length > 1 && t[0][1] - t[1][1] < .08) continue; const n = t[0][0], j = pid.get(norm(n)), old = people[i][0]; if (j !== undefined && j !== i) { if (people[j][1] && nameLike(people[j][1], old) === false) continue; for (const s of songs) for (const f of [7, 9, 10, 11]) s[f] = [...new Set(s[f].map(z => z === i ? j : z))]; if (!people[j][1]) people[j][1] = old; } else { people[i] = [n, old]; pid.set(norm(n), i); } renamed++; near2.push(old + '→' + n); }
  }
  // 「風鳴翼（水樹奈々）」歸到水樹奈々，角色名放到角色欄；「水樹奈々（唱片公司）」也歸到本人。兩邊都是已知的名字時不動
  { const used = new Set(songs.flatMap(s => [...s[7], ...s[9], ...s[10], ...s[11]])), to = new Map();
    for (const i of used) { const m = people[i][0].normalize('NFKC').match(/^([^()]+?)\s*\(\s*(CV\s*[.:]?\s*)?([^()]+?)\s*\)$/i); if (!m || /[×&＆、,\/]|feat/i.test(people[i][0])) continue; const a = pid.get(norm(m[1])), b = pid.get(norm(m[3])), A = a !== undefined && used.has(a), B = b !== undefined && used.has(b); if (B && (!A || m[2])) to.set(i, [b, m[1].trim()]); else if (A && !B) to.set(i, [a, '']); }
    if (to.size) for (const s of songs) { const role = s[7].map(i => to.get(i)?.[1]).filter(Boolean); if (role.length && !s[8]) s[8] = uniq(role).join('、'); for (const f of [7, 9, 10, 11]) if (s[f].some(i => to.has(i))) s[f] = [...new Set(s[f].map(i => to.get(i)?.[0] ?? i))]; }
    renamed += to.size; near2.push('括號名稱 ' + to.size); }
  // OST 與劇中歌專輯
  const find = matcher([...animes, ...bad]), seen = new Set(), nul = ['', '', ''];
  for (const k of Object.keys(wd.ost).sort((a, b) => (b === 'ins') - (a === 'ins'))) for (const o of wd.ost[k]) {
    if (seen.has(o.id) || o.tags.some(t => /hentai|eroge|adult/i.test(t))) continue;
    const y = +o.d.slice(0, 4) || 0, x = find(o.s, y); if (x && x.i === undefined) continue; if (!x && k === 'ins') continue;
    seen.add(o.id); const who = PP(o.c.filter(c => c[0] !== 'Various Artists').map(c => [c[0], c[1] === c[0] ? '' : c[1]]));
    songs.push(['o' + o.id, x ? x.i : -1, k === 'ins' ? 2 : 3, 0, k === 'ins' ? '專輯' : '', o.s, '', k === 'ins' ? who : [], '', k === 'ins' ? [] : who, [], [], '', y]);
  }
  // 影片說明同時寫到歌名和歌手時，也採用
  const pool = Object.entries(video.mv).flatMap(([p, l]) => l.filter(([, t]) => !NOT.test(t)).map(([id, t]) => ({ id, t, n: norm(plain(t)), pg: norm(p), base: norm(p.replace(/ \(.*\)$/, '')) })));
  const same = new Map(); for (const s of songs) if (s[2] !== 3) for (const t of new Set([s[5], s[6]].map(norm))) (same.get(t) || same.set(t, new Set()).get(t)).add(s[7].join());
  for (const s of songs) {
    if (s[2] === 3 || s[4] || !s[7].length) continue;
    const names = [...nmOf(s[7])].filter(n => n.length > 2), ts = [s[5], s[6]].map(norm).filter(t => t.length > 2); if (!names.length || !ts.length) continue;
    for (const v of pool) if ((ts.some(t => v.n.includes(t)) && names.some(n => v.n.includes(n) || v.pg.includes(n))) || (v.base.length > 5 && v.base === v.n && ts.includes(v.base) && same.get(v.base).size === 1)) add(s, v.id, v.t);
  }
  // 依影片的實際標題判斷版本，完整版優先；不能嵌入、已刪除或標題對不上的不採用
  const M = video.meta || {}; let videoN = 0, tvN = 0;
  // 動畫片頭、片尾影片：長度約一分半，標題要寫明是 OP／ED 或 TV 版，而且片頭片尾不能對錯
  const isTV = ([title, ch, sec], s, x, ts) => {
    const t = title.normalize('NFKC'); if (sec && (sec < 55 || sec > 130) || /\blive\b|ライブ|from \d{4}|#shorts|\bspot\b|\bMV\b|music video|short ver|live ?ver|\bPV\b|第\d弾|introductory|special movie|behind|告知|試聴|視聴/i.test(t)) return false;
    if (/tv ?(?:size|サイズ)/i.test(t) && ts.some(w => norm(t).includes(w))) return true;
    const op = /オープニング|\b(?:NC)?OP\d*\b|opening/i.test(t) || /OP(?:映像|テーマ|主題歌|ムービー)/.test(t), ed = /エンディング|\b(?:NC)?ED\d*\b|ending/i.test(t) || /ED(?:映像|テーマ|主題歌|ムービー)/.test(t); if (op !== ed && (s[2] === 0) !== op) return false;
    let n = norm(t); for (const w of [x?.jp, x?.zh, x?.a.a].map(w => norm(w)).filter(w => w && !ts.includes(w))) n = n.replace(w, ''); for (const w of [x?.jp, x?.a.a].map(w => norm(w))) if (ts.includes(w)) { const i = n.indexOf(w); n = n.slice(0, i) + n.slice(i + w.length); }
    return ts.some(w => n.includes(w)) && (op || ed || /tv ?(?:size|サイズ|ver|edit)|TVアニメ|テレビアニメ|ノンクレジット|ノンテロップ|creditless|主題歌/i.test(t));
  };
  for (const [s, l] of cand) {
    const ts = [s[5], s[6]].map(norm).filter(Boolean);
    const all = l.flatMap(c => {
      const m = M[c.id]; if (typeof m === 'number') return [];
      if (m && !c.sure && !ts.some(t => norm(m[0]).includes(t))) return [];
      let k = m ? videoClass(m[0], m[1]) : videoClass(c.label); if (m?.[2]) { if (k === 'u') k = m[2] >= 150 ? 'f' : m[2] <= 115 ? 't' : 'u'; else if (/[fm]/.test(k) && m[2] <= 115) k = 't'; } return k === 'n' ? [] : [[RANK.indexOf(k), c.id, k, m]];
    }).sort((a, b) => a[0] - b[0]), ok = all[0];
    if (ok) { s[14] = ok[1]; s[15] = ok[2]; videoN++; }
    if (ok && ok[2] !== 't' && s[2] < 2) { const tv = all.find(z => z[2] === 't' && Array.isArray(z[3]) && isTV(z[3], s, animes[s[1]], ts)); if (tv) { while (s.length < 17) s.push(''); s[17] = tv[1]; tvN++; } }
  }
  for (const s of songs) for (const i of [5, 6]) s[i] = s[i].replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
  const SE = { WINTER: 0, SPRING: 1, SUMMER: 2, FALL: 3 }, MF = ['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL'];
  // 搜尋用的讀音：沒有羅馬字的日文歌名和人名，以及官方影片標題裡的英文
  if (reader) {
    for (const s of songs) { const r = CJK.test(s[5]) && !s[6] ? flat(reader.read(s[5])) : '', m = M[s[14]], seen = norm(s[5] + s[6] + s[7].map(i => people[i].join('')).join('')), en = Array.isArray(m) ? uniq((m[0].normalize('NFKC').match(/[A-Za-z][A-Za-z'’]{2,}/g) || []).map(x => x.toLowerCase().replace(/['’]/g, ''))).filter(x => !/^(?:official|music|video|audio|lyrics?|full|ver|version|size|opening|ending|theme|song|anime|feat|from|the|and|for|with|creditless|animation|clip|short|live|tour|youtube|edit|topic|series)$/.test(x) && !seen.includes(x)).slice(0, 8).join(' ') : ''; if (r || en) { while (s.length < 16) s.push(''); s[16] = [r, en].filter(Boolean).join(' '); } }
    for (const p of people) if (p && CJK.test(p[0]) && !p[1] && p[0].length < 30) { const r = flat(reader.read(p[0])); if (r.length > 1) { p[1] ||= ''; p[2] = r; } }
    for (const [i, z] of zhOf) { const p = people[i]; p[1] ||= ''; p[2] ||= ''; p[3] = z; }
  }
  return {
    date, genres: GENRES.map(g => g[0]), people,
    anime: animes.map(x => [x.jp, x.a.a === x.jp ? '' : x.a.a, x.zh, uniq([x.a.e, ...x.a.sy].filter(s => s.length < 60)).join('|'), x.y, SE[x.a.se] ?? -1, MF.indexOf(x.a.mf), x.src, x.g, x.a.sr.join('|'), x.a.al, x.pg, x.zp]),
    songs, candidates: [...new Set([...cand.values()].flat().map(c => c.id))], fixes, added, renamed, near2, sung, stats: { wikiN, named, video: videoN, tv: tvN }
  };
}
