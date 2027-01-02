// 讀出維基百科表格裡的主題歌（有「曲名」和「歌手」欄位的表格），處理合併儲存格
export function tables(t) {
  t = t.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '');
  for (let i = 0; i < 4; i++) t = t.replace(/\{\{\s*(?:R|Sfnp?|Refnest|Refn|Efn2?(?:-\w+)?|Notetag|要出典[^|{}]*|信頼性要検証|要検証[^|{}]*|Anchors?|Color|0|Nowrap|nobr|Small|lang\|\w+|ruby)\s*(?:\|([^{}]*))?\}\}/gi, (m, a) => /^\{\{\s*(?:Color|Nowrap|nobr|Small|lang)/i.test(m) ? (a || '').split('|').pop() : /^\{\{\s*ruby/i.test(m) ? (a || '').split('|')[0] : '');
  const out = [], path = []; let tb = null, depth = 0;
  for (const l of t.split('\n')) {
    const h = !depth && l.match(/^(=+)(.*?)=+\s*$/); if (h) { path.length = h[1].length; path[h[1].length] = h[2].trim(); continue; }
    if (/^\s*:*\{\|/.test(l)) { if (!depth++) { tb = { ctx: path.filter(Boolean), L: [] }; continue; } }
    if (depth && /^\s*\|\}/.test(l)) { if (!--depth) { const r = parse(tb); if (r) out.push(...r); tb = null; } continue; }
    if (depth === 1) tb.L.push(l);
  }
  return out;
  function parse({ ctx, L }) {
    if (!/曲|歌|タイトル|テーマ/.test(L.join(''))) return null;
    const R = [[]]; let cap = '', c = null;
    for (const l of L) {
      if (/^\s*\|-/.test(l)) { R.push([]); c = null; continue; }
      if (/^\s*\|\+/.test(l)) { cap = l.replace(/^\s*\|\+/, ''); continue; }
      const m = l.match(/^\s*([|!])(.*)$/);
      if (!m) { if (c) c.x += '\n' + l; continue; }
      const P = []; let b = '', d = 0; const s = m[2], sep = m[1] === '!' ? /^(\|\||!!)/ : /^\|\|/;
      for (let i = 0; i < s.length; i++) { const two = s.slice(i, i + 2); if (two === '[[' || two === '{{') { d++; b += two; i++; } else if (two === ']]' || two === '}}') { d--; b += two; i++; } else if (d <= 0 && sep.test(two)) { P.push(b); b = ''; i++; } else b += s[i]; }
      P.push(b);
      for (const q of P) { const a = q.match(/^([^[\]{}|]*)\|(?!\|)([\s\S]*)$/), at = a ? a[1] : ''; c = { x: a ? a[2] : q, h: m[1] === '!', r: +(at.match(/rowspan\s*=\s*"?\s*(\d+)/i)?.[1] || 1), c: +(at.match(/colspan\s*=\s*"?\s*(\d+)/i)?.[1] || 1) }; R.at(-1).push(c); }
    }
    const G = [], rows = R.filter(r => r.length);
    rows.forEach((r, y) => { G[y] ??= []; let x = 0; for (const c of r) { while (G[y][x]) x++; for (let i = 0; i < Math.min(c.r, 200); i++) for (let j = 0; j < Math.min(c.c, 30); j++) if (y + i < rows.length) (G[y + i] ??= [])[x + j] = { ...c, top: i === 0, left: j === 0 }; x += c.c; } });
    const tx = c => c ? c.x.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/<[^>]*>|'{2,}|\s/g, '') : '';
    const N = [[/^(曲名|楽曲名?|楽曲タイトル|タイトル|曲|題名|歌曲名|主題歌|テーマ曲|テーマ曲名|曲目|主題歌名)(（.*）)?$/, 't'], [/^(歌手|歌手名|アーティスト|アーティスト名|歌唱|歌|唄|うた|歌唱者|ボーカル|演奏|歌・?演奏|歌唱・演奏|歌手・?グループ|歌唱アーティスト)(（.*）)?$/, 'p'], [/^作詞(者|家)?$/, 'l'], [/^作曲(者|家)?$/, 'c'], [/^編曲(者|家)?$/, 'm'], [/^(作詞・作曲|作詞\/作曲|作詞／作曲)$/, 'lc'], [/^(種別|区分|種類|使用|使用区分|用途|テーマ|OP\/ED|分類|形式)$/, 'k'], [/^(代|#|順|No\.?|回|番号|代目|数|)$/i, 'n']];
    let col = null, grp = ''; const out = [];
    G.forEach((r, y) => {
      const map = {}; r.forEach((c, x) => { const v = tx(c); for (const [re, k] of N) if (re.test(v)) { map[k] ??= x; break; } });
      if (map.t !== undefined && map.p !== undefined && map.t !== map.p) { col = map; return; }
      const uniq = new Set(r.filter(Boolean).map(c => c.x)); if (uniq.size === 1) { grp = tx(r[0]).slice(0, 40); return; }
      if (!col) return; const t = r[col.t], p = r[col.p]; if (!t || !tx(t) || t.x === p?.x || /^[-ー―–—]$/.test(tx(t))) return;
      if (!t.top && out.length && out.at(-1).y0 === t.x) return; // 同一首歌跨多列
      const g = k => (col[k] === undefined ? '' : r[col[k]]?.x || '').trim().slice(0, 220), no = tx(r[col.n ?? 0]).match(/^(?:OP|ED|第)?(\d{1,3})(?:代目?|期)?$/)?.[1];
      out.push({ y0: t.x, v: [+(no || 0), g('t'), g('p'), g('l') || g('lc'), g('c') || g('lc'), g('m'), [...ctx, cap.trim(), grp, col.k !== undefined ? tx(r[col.k]).slice(0, 20) : ''].filter(Boolean).join(' > ').slice(0, 200)] });
    });
    return out.length ? out.map(o => o.v) : null;
  }
}
