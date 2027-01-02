// 日文歌名的讀音（羅馬字），用來核對「蒼のワルツ」和「Ao no Waltz」是不是同一首
import { createRequire } from 'module'; import path from 'path';
const req = createRequire(import.meta.url), kuromoji = req('kuromoji');
const T = {}; 'ア a イ i ウ u エ e オ o カ ka キ ki ク ku ケ ke コ ko サ sa シ shi ス su セ se ソ so タ ta チ chi ツ tsu テ te ト to ナ na ニ ni ヌ nu ネ ne ノ no ハ ha ヒ hi フ fu ヘ he ホ ho マ ma ミ mi ム mu メ me モ mo ヤ ya ユ yu ヨ yo ラ ra リ ri ル ru レ re ロ ro ワ wa ヰ i ヱ e ヲ o ン n ガ ga ギ gi グ gu ゲ ge ゴ go ザ za ジ ji ズ zu ゼ ze ゾ zo ダ da ヂ ji ヅ zu デ de ド do バ ba ビ bi ブ bu ベ be ボ bo パ pa ピ pi プ pu ペ pe ポ po ヴ vu キャ kya キュ kyu キョ kyo シャ sha シュ shu ショ sho シェ she チャ cha チュ chu チョ cho チェ che ニャ nya ニュ nyu ニョ nyo ヒャ hya ヒュ hyu ヒョ hyo ミャ mya ミュ myu ミョ myo リャ rya リュ ryu リョ ryo ギャ gya ギュ gyu ギョ gyo ジャ ja ジュ ju ジョ jo ジェ je ビャ bya ビュ byu ビョ byo ピャ pya ピュ pyu ピョ pyo ファ fa フィ fi フェ fe フォ fo フュ fyu ティ ti ディ di デュ dyu トゥ tu ドゥ du ウィ wi ウェ we ウォ wo ヴァ va ヴィ vi ヴェ ve ヴォ vo ァ a ィ i ゥ u ェ e ォ o ャ ya ュ yu ョ yo ヮ wa'.split(' ').forEach((v, i, a) => { if (i % 2 === 0) T[v] = a[i + 1]; });
const kata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
function roma(s) { s = kata(s); let o = '', dbl = false; for (let i = 0; i < s.length; i++) { if (s[i] === 'ッ') { dbl = true; continue; } if (s[i] === 'ー') continue; let v = T[s.slice(i, i + 2)]; if (v) i++; else v = T[s[i]] ?? (/[a-z0-9]/i.test(s[i]) ? s[i].toLowerCase() : ''); if (dbl && v) { v = v[0] + v; dbl = false; } o += v; } return o; }
// 長音、は／わ、づ／ず 等寫法差異一律視為相同
export const flat = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/dzu|du(?![a-z]*$)/g, 'zu').replace(/tch/g, 'cch').replace(/wo/g, 'o').replace(/o[uoh]+(?![aiueo])/g, 'o').replace(/ou|oo/g, 'o').replace(/uu/g, 'u').replace(/mb/g, 'nb').replace(/mp/g, 'np');
// 只看子音，用來比對外來語：ワルツ（warutsu）和 Waltz
const bone = s => flat(s).replace(/ck/g, 'k').replace(/ph/g, 'f').replace(/tsu|tz|ts|th|sh|z|c(?=[eiy])/g, 's').replace(/ch|j|dg/g, 't').replace(/[cq]/g, 'k').replace(/x/g, 'ks').replace(/l/g, 'r').replace(/v/g, 'b').replace(/[aiueoyhw]/g, '').replace(/(.)\1+/g, '$1');
function lev(a, b) { if (!a || !b) return 0; let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; } return 1 - p[b.length] / Math.max(a.length, b.length); }
export async function makeReader() {
  const tk = await new Promise((ok, no) => kuromoji.builder({ dicPath: path.join(path.dirname(req.resolve('kuromoji/package.json')), 'dict') }).build((e, t) => e ? no(e) : ok(t))), memo = new Map();
  // 唸法：助詞用實際發音，其餘用字典讀音
  const read = s => { if (!memo.has(s)) memo.set(s, tk.tokenize(s.normalize('NFKC')).map(t => roma(t.pos === '助詞' && t.pronunciation ? t.pronunciation : t.reading && t.reading !== '*' ? t.reading : t.surface_form)).join('')); return memo.get(s); };
  return { read, same(jp, ro) { const r = flat(ro), v = flat(read(jp)), x = bone(ro), y = bone(read(jp)); return { full: lev(v, r), bone: Math.min(x.length, y.length) < 3 ? 0 : lev(x, y), len: r.length }; } };
}
