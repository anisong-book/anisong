import { tables } from './tables.mjs';
// 從日文維基百科原始碼取出：分類、資訊框、歌曲段落（記錄完整的標題路徑）
export function extract(t) {
  const t0 = t;
  t = t.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/\{\{(R|Sfnp?|Refnest|Efn)\|[^{}]*\}\}/gi, '');
  const cats = [...t.matchAll(/\[\[(?:Category|カテゴリ):([^\]|]+)/gi)].map(m => m[1].trim());
  const info = [...t.matchAll(/\{\{\s*Infobox animanga\/([A-Za-z]+)([\s\S]*?)(?=\{\{\s*Infobox animanga\/|\n\}\}\s*\n\s*(?:\{\{Infobox|\{\{(?!Infobox)|'''|『|「)|$)/gi)].map(m => {
    const f = k => (m[2].slice(0, 6000).match(new RegExp('\\|\\s*' + k + '\\s*=\\s*([^\\n]*)')) || [])[1]?.slice(0, 120) || '';
    return [m[1], f('タイトル'), f('原作'), f('ジャンル'), f('放送開始') || f('封切日') || f('開始')];
  }).slice(0, 25);
  const L = t.split('\n'), ex = [], path = []; let until = -1;
  L.forEach((l, i) => {
    const hd = l.match(/^(=+)(.*?)=+\s*$/); if (hd) { path.length = hd[1].length; path[hd[1].length] = hd[2]; }
    if (i <= until || !/挿入歌|劇中歌|主題歌|オープニング|エンディング/.test(l) || l.length > 160 || /^\s*[|!]/.test(l)) return;
    const h = (l.match(/^=+/) || [''])[0].length; let j = i + 1;
    while (j < L.length && j < i + 140) { const m = L[j].match(/^=+/); if (m && (!h || m[0].length <= h)) break; j++; }
    const body = L.slice(i, j).filter(x => x.trim() && !/^\s*[|!{]/.test(x)).map(x => x.slice(0, 300));
    if (body.some(x => /[「『]/.test(x))) ex.push([path.slice(0, h || undefined).filter(Boolean).join(' > '), ...body]);
    until = j - 1;
  });
  const tb = tables(t0); return { cats, info, ex, ...(tb.length && { tb }) };
}
