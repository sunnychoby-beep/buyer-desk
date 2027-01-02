// Pure helpers: reading lists, building emails, counting results. No page code here.
export const TYPES = [
  ['Importer', 'Buys from abroad and sells in their country'],
  ['Distributor', 'Holds stock and supplies dealers in a region'],
  ['Wholesaler', 'Sells in bulk to shops and small businesses'],
  ['Retail chain', 'Shops and supermarkets that buy directly'],
  ['Manufacturer', 'Uses your product to make theirs'],
  ['Brand owner', 'Sells under its own label, made by others'],
  ['Sourcing agent', 'Finds suppliers for other companies, for a commission'],
  ['Online seller', 'Sells on marketplaces or its own web shop'],
  ['Contractor', 'Buys for building and installation projects'],
  ['Hotel and restaurant supplier', 'Supplies hotels, restaurants and caterers'],
  ['Government supplier', 'Supplies public tenders and institutions']
];
export const STAGES = [['new', 'Not contacted'], ['contacted', 'Contacted'], ['talking', 'In conversation'], ['sample', 'Sample or quote'], ['won', 'Order won'], ['lost', 'Closed']];
export const COUNTRIES = 'Afghanistan,Albania,Algeria,Angola,Argentina,Armenia,Australia,Austria,Azerbaijan,Bahrain,Bangladesh,Belarus,Belgium,Benin,Bhutan,Bolivia,Bosnia and Herzegovina,Botswana,Brazil,Brunei,Bulgaria,Burkina Faso,Cambodia,Cameroon,Canada,Chad,Chile,China,Colombia,Congo,Costa Rica,Croatia,Cyprus,Czechia,Denmark,Djibouti,Dominican Republic,Ecuador,Egypt,El Salvador,Estonia,Ethiopia,Fiji,Finland,France,Gabon,Gambia,Georgia,Germany,Ghana,Greece,Guatemala,Guinea,Guyana,Honduras,Hong Kong,Hungary,Iceland,Indonesia,Iraq,Ireland,Israel,Italy,Ivory Coast,Jamaica,Japan,Jordan,Kazakhstan,Kenya,Kuwait,Kyrgyzstan,Laos,Latvia,Lebanon,Liberia,Libya,Lithuania,Luxembourg,Madagascar,Malawi,Malaysia,Maldives,Mali,Malta,Mauritania,Mauritius,Mexico,Moldova,Mongolia,Montenegro,Morocco,Mozambique,Myanmar,Namibia,Nepal,Netherlands,New Zealand,Nicaragua,Niger,Nigeria,North Macedonia,Norway,Oman,Panama,Papua New Guinea,Paraguay,Peru,Philippines,Poland,Portugal,Qatar,Romania,Rwanda,Saudi Arabia,Senegal,Serbia,Seychelles,Sierra Leone,Singapore,Slovakia,Slovenia,Somalia,South Africa,South Korea,Spain,Sri Lanka,Sudan,Suriname,Sweden,Switzerland,Taiwan,Tajikistan,Tanzania,Thailand,Togo,Trinidad and Tobago,Tunisia,Turkey,Turkmenistan,Uganda,Ukraine,United Arab Emirates,United Kingdom,United States,Uruguay,Uzbekistan,Vietnam,Yemen,Zambia,Zimbabwe'.split(',');
export const STRICT = ['Germany', 'Austria', 'Canada'];

export const uid = () => crypto.randomUUID().replaceAll('-', '');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeUrl = u => { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) { if (/^[a-z][a-z0-9+.-]*:/i.test(u) && !/^[\w.-]+:\d+/.test(u)) return ''; u = 'https://' + u; } try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
export const validEmail = e => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/i.test(String(e || '').trim());
export const norm = s => String(s || '').toLowerCase().replace(/\b(llc|l\.l\.c|ltd|limited|inc|corp|co|company|gmbh|fze|fzco|pvt|private|est|trading)\b\.?/g, '').replace(/[^\p{L}\p{N}]/gu, '');
export const domain = u => { try { return new URL(safeUrl(u)).hostname.replace(/^www\./, ''); } catch { return ''; } };

export function isKnown(list, b) {
  const n = norm(b.company), e = (b.email || '').toLowerCase(), d = domain(b.website);
  return list.find(x => (e && x.email?.toLowerCase() === e) || (d && domain(x.website) === d) || (n.length > 2 && norm(x.company) === n && (!b.country || !x.country || x.country === b.country)));
}

export function parseCSV(t) {
  t = t.replace(/^\uFEFF/, '');
  const first = t.slice(0, t.indexOf('\n') < 0 ? t.length : t.indexOf('\n'));
  const sep = [',', ';', '\t', '|'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(r => r.some(Boolean));
}

async function unzip(buf) {
  const v = new DataView(buf), files = {};
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw Error('This file could not be opened. Save it as .xlsx or .csv and try again.');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i--;) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true);
    const at = v.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    files[name] = async () => {
      const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = new Uint8Array(buf, s, size);
      return how ? new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw);
    };
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return files;
}
export async function parseXLSX(buf) {
  const f = await unzip(buf), xml = async n => new DOMParser().parseFromString(await f[n](), 'text/xml');
  const shared = f['xl/sharedStrings.xml'] ? [...(await xml('xl/sharedStrings.xml')).getElementsByTagNameNS('*', 'si')].map(s => [...s.getElementsByTagNameNS('*', 't')].filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [];
  let best = [];
  for (const n of Object.keys(f).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()) {
    const rows = [...(await xml(n)).getElementsByTagNameNS('*', 'row')].map(r => {
      const out = [];
      for (const c of r.getElementsByTagNameNS('*', 'c')) {
        const ref = (c.getAttribute('r') || '').match(/[A-Z]+/)?.[0];
        const i = ref ? [...ref].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : out.length;
        const val = c.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? '';
        out[i] = (c.getAttribute('t') === 's' ? shared[+val] : c.getAttribute('t') === 'inlineStr' ? c.textContent : val)?.trim() ?? '';
      }
      return Array.from(out, x => x ?? '');
    }).filter(r => r.some(Boolean));
    if (rows.length > best.length) best = rows;
  }
  return best;
}

export const FIELDS = [['company', 'Company name'], ['email', 'Email'], ['website', 'Website'], ['country', 'Country'], ['city', 'City'], ['contact', 'Contact person'], ['phone', 'Phone'], ['type', 'Buyer type'], ['product', 'What they buy']];
const HINT = {
  company: [/^(consignee|buyer|importer|customer|company|notify)( ?party)?( ?name)?$/, /(consignee|importer|buyer).*name/, /company|organi[sz]ation|account|business name/, /consignee|importer|buyer/, /^name$/],
  email: [/e-?mail/], website: [/web|url|domain/],
  country: [/(consignee|importer|buyer|destination).*country|country.*(destination|import)/, /^country$|country/],
  city: [/(consignee|importer|buyer).*city/, /city|town/], contact: [/contact.*(person|name)|^contact$|person|full ?name|first ?name/],
  phone: [/phone|mobile|tel|whatsapp/], type: [/buyer.*type|type.*buyer|category|^type$|business type/], product: [/product.*desc|goods.*desc|description|product|commodity|item/]
};
const NOT = { company: /email|phone|country|city|address|web|type|code|id$/, country: /origin|export|ship|code/, city: /export|ship/, contact: /email|phone|number|no\.?$/, email: /ship|export|suppl/, product: /code|type/, type: /product/, phone: /ship|export|suppl/, website: /ship|export|suppl/ };
export function guessColumns(head) {
  const map = {}, used = new Set(), h = head.map(x => String(x).toLowerCase().replace(/[_\s]+/g, ' ').trim());
  for (const [f] of [['email'], ['website'], ['country'], ['city'], ['phone'], ['type'], ['company'], ['contact'], ['product']]) {
    map[f] = -1;
    for (const re of HINT[f]) {
      const i = h.findIndex((x, n) => !used.has(n) && re.test(x) && !NOT[f]?.test(x) && !/shipper|exporter|supplier/.test(x));
      if (i >= 0) { map[f] = i; used.add(i); break; }
    }
  }
  return map;
}
export function headerRow(rows) {
  let best = 0, score = -1;
  rows.slice(0, 15).forEach((r, i) => { const s = Object.values(guessColumns(r)).filter(x => x >= 0).length; if (s > score) { score = s; best = i; } });
  return best;
}
export function rowsToBuyers(rows, map, country) {
  const seen = [], index = new Map();
  for (const r of rows) {
    const b = {}; for (const [f] of FIELDS) b[f] = map[f] >= 0 ? String(r[map[f]] ?? '').trim().slice(0, 300) : '';
    b.email = (b.email.match(/[^\s,;<>"]+@[^\s,;<>"]+\.[a-z]{2,}/i)?.[0] || '').toLowerCase();
    if (!b.company && b.email) b.company = b.email.split('@')[1];
    if (!b.company) continue;
    b.country ||= country || '';
    const key = norm(b.company) || b.email, old = index.get(key);
    if (old) { old.rows++; for (const [f] of FIELDS) old[f] ||= b[f]; } else { b.rows = 1; index.set(key, b); seen.push(b); }
  }
  return seen;
}

// ---------- Map search ----------
// Words that say nothing about the product on their own. They only count next to a real product word.
const WEAK = new Set('from with and the for of products product quality indian india export exports parts part spare spares supplies supply equipment goods items material materials accessories tools machine machines machinery fresh frozen organic natural pure premium fine raw dry handmade steel'.split(' '));
// Shops the map already labels by what they sell.
const SHOPS = [[/\b(auto|car|vehicle|automotive)\b.*\b(parts?|spares?|accessor\w*)\b/, 'shop', 'car_parts'], [/\b(motor ?cycle|bike|two wheeler)\b.*\b(parts?|spares?)\b/, 'shop', 'motorcycle'], [/\bt[iy]res?\b/, 'shop', 'tyres'], [/\bglass\b(?!ware)/, 'shop|craft', 'glaziery|glazier'], [/\b(fabric|textile|cloth)s?\b/, 'shop', 'fabric'], [/\b(garment|apparel|clothing|t-?shirt)s?\b/, 'shop', 'clothes'], [/\bfurniture\b/, 'shop', 'furniture'], [/\b(carpet|rug)s?\b/, 'shop', 'carpet'], [/\btiles?\b/, 'shop', 'tiles|flooring'], [/\bspices?\b/, 'shop', 'spices'], [/\btea\b/, 'shop', 'tea'], [/\bjewel\w*/, 'shop', 'jewelry'], [/\b(shoe|footwear)s?\b/, 'shop', 'shoes'], [/\bhardware\b/, 'shop', 'hardware|doityourself'], [/\b(fertili[sz]er|seed|pesticide)s?\b/, 'shop', 'agrarian']];
const NOT_TRADE = /^(government|political_party|ngo|association|charity|religion|diplomatic|educational_institution|university|research|foundation|union|quango|administrative|visa|employment_agency|lawyer|notary|accountant|tax_advisor|insurance|financial|financial_advisor|estate_agent|newspaper|telecommunication|coworking|travel_agent|medical|therapist|vacant|no|optician|hairdresser|beauty|massage|tattoo|laundry|dry_cleaning|funeral_directors|ticket|lottery|bookmaker|money_lender|pawnbroker|photo_studio)$/;
const OFFICIAL = /\b(ministry|department|dept|municipal\w*|county|embassy|consulate|parliament|commission|authority|court|police|party|church|mosque|temple|school|college|university|hospital|clinic|association|society|union|foundation|ngo)\b/i;
export function mapPlan(product) {
  const p = String(product).toLowerCase(), words = [...new Set(p.split(/[^\p{L}]+/u))].filter(w => w.length > 2 && !WEAK.has(w)).map(w => /(ch|sh|x|ss)es$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : w).slice(0, 4);
  return { words, tags: SHOPS.filter(x => x[0].test(p)).map(x => [x[1], x[2]]) };
}
export function mapQuery(product, country) {
  const { words, tags } = mapPlan(product), rows = tags.map(([k, v]) => k.split('|').map(k => `nwr["name"]["${k}"~"^(${v})$"](area.a);`).join(''));
  if (words.length) rows.push(`nwr["name"~"(^|[^a-z])(${words.join('|')})(s|es)?([^a-z]|$)",i][~"^(shop|office|craft|industrial|wholesale)$"~"."](area.a);`);
  return rows.length ? `[out:json][timeout:50];area["name:en"="${country}"]["admin_level"="2"]->.a;(${rows.join('')});out center tags 400;` : '';
}
// 0 means leave it out. Higher means a closer match.
export function mapScore(t, product) {
  const { words, tags } = mapPlan(product), name = `${t['name:en'] || ''} ${t.name || ''}`.toLowerCase(), kinds = ['shop', 'office', 'craft', 'industrial', 'wholesale'].map(k => t[k]).filter(Boolean);
  if (!name.trim() || name.length > 90 || !kinds.length || OFFICIAL.test(name) || kinds.some(k => NOT_TRADE.test(k)) || t.disused === 'yes' || t.abandoned === 'yes') return 0;
  const hit = words.filter(w => new RegExp(`(^|[^\\p{L}])${w}(s|es)?([^\\p{L}]|$)`, 'u').test(name)).length, shop = tags.some(([k, v]) => k.split('|').some(k => new RegExp(`^(${v})$`).test(t[k] || '')));
  if (!shop && (!hit || words.length > 1 && hit < words.length && !t.wholesale && !/^(company|yes)$/.test(t.office || '') && !t.craft && !t.industrial && t.shop !== 'wholesale' && t.shop !== 'trade')) return 0;
  return (shop ? 4 : 0) + hit * 2 + (t.wholesale || ['wholesale', 'trade'].includes(t.shop) ? 3 : 0) + (t.email || t['contact:email'] ? 3 : 0) + (t.website || t['contact:website'] ? 2 : 0) + (t.phone || t['contact:phone'] ? 1 : 0);
}

// ---------- Emails ----------
export function signature(me) { return ['Regards,', me.name, me.company, me.website, me.address].filter(Boolean).join('\n'); }
export function fullBody(m, me) { return `${m.body.trim()}\n\n${signature(me)}\n\nIf this is not relevant, reply "no" and I will not write again.`; }
export function plainMail(b, me) {
  const hi = `Hello ${b.contact || b.company + ' team'},`, p = me.product;
  const line = b.why ? `I came across ${b.company}: ${b.why.replace(/\.?$/, '.')}` : `I am writing to ${b.company} because you work as ${/^[aeiou]/i.test(b.type) ? 'an' : 'a'} ${(b.type || 'buyer').toLowerCase()} in ${b.country || 'your market'}.`;
  return { subject: `${p} from India for ${b.company}`.slice(0, 90), body: `${hi}\n\n${line}\n\n${me.company || 'We'} ${me.company ? 'supplies' : 'supply'} ${p} from India.${me.facts ? ' ' + me.facts.split('\n')[0].trim() : ''}\n\nWould it help if I sent you our product list?`, reason: 'Basic version, filled in without Claude. Read it and add one line of your own.', follow1: `${hi}\n\nI wrote last week about ${p} from India. If someone else looks after purchasing, could you tell me who to write to?`, follow2: `${hi}\n\nThis is my last note about ${p}. If you plan to compare suppliers later, I can send details then. Should I keep you on my list?` };
}
const b64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (const x of b) o += String.fromCharCode(x); return btoa(o); };
const header = s => String(s).replace(/[\r\n]+/g, ' ');
const word = s => /^[\x20-\x7e]*$/.test(s) ? s : [...s].reduce((a, c) => { const l = a.at(-1); new TextEncoder().encode(l + c).length > 42 ? a.push(c) : a[a.length - 1] = l + c; return a; }, ['']).map(x => `=?UTF-8?B?${b64(x)}?=`).join('\r\n ');
const wrap = s => s.replace(/.{76}/g, '$&\r\n');
export function mime({ from, name, to, subject, text, pixel, replyTo }) {
  const h = [`From: ${name ? word(header(name).replace(/["<>]/g, '')) + ' ' : ''}<${header(from)}>`, `To: ${header(to)}`, `Subject: ${word(header(subject))}`, 'MIME-Version: 1.0'];
  if (replyTo) h.push(`In-Reply-To: ${header(replyTo)}`, `References: ${header(replyTo)}`);
  const plain = `Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(text))}`;
  if (!pixel) return h.join('\r\n') + '\r\n' + plain;
  const b = 'bd' + uid(), htmlPart = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${esc(text).replace(/\n/g, '<br>')}</div><img src="${esc(pixel)}" width="1" height="1" alt="">`;
  return h.join('\r\n') + `\r\nContent-Type: multipart/alternative; boundary="${b}"\r\n\r\n--${b}\r\n${plain}\r\n--${b}\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(htmlPart))}\r\n--${b}--`;
}
export const rawMail = m => b64(mime(m)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

// ---------- Counting ----------
// Every sent email is in exactly one of: replied, seen, unseen, unknown, failed.
export function counts(buyers) {
  const c = { sent: 0, replied: 0, seen: 0, unseen: 0, unknown: 0, failed: 0, contacted: 0, talking: 0 };
  for (const b of buyers) {
    const went = b.mails.filter(m => m.sentAt);
    if (went.length) c.contacted++;
    if (b.stage === 'talking' || b.stage === 'sample') c.talking++;
    const last = b.replyAt ? went.filter(m => m.status !== 'failed' && m.sentAt <= b.replyAt).at(-1) : null;
    for (const m of went) { c.sent++; c[m.status === 'failed' ? 'failed' : m === last ? 'replied' : m.seenAt ? 'seen' : m.tracked ? 'unseen' : 'unknown']++; }
  }
  return c;
}
export const DAY = 864e5;
export function dueMails(buyers, now = Date.now()) {
  return buyers.flatMap(b => b.noContact || b.replyAt || ['talking', 'sample', 'won', 'lost'].includes(b.stage) ? [] : b.mails.filter(m => m.step > 0 && m.status === 'approved' && m.dueAt && m.dueAt <= now && b.mails.find(x => x.step === m.step - 1)?.status === 'sent').map(m => ({ b, m })));
}
