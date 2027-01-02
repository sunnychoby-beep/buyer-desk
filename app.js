import { TYPES, STAGES, COUNTRIES, STRICT, FIELDS, DAY, uid, esc, safeUrl, validEmail, domain, isKnown, parseCSV, parseXLSX, guessColumns, headerRow, rowsToBuyers, signature, fullBody, plainMail, rawMail, counts, dueMails } from './lib.js?v=2';
import { MP, MA, MF, mInput, mChange, outboundHome, inboundHome, inboundCard, inboundTodo, waiting, newEnquiries, postsDue, checkList, risks } from './more.js?v=2';
export { S, ui, job, $, $$, esc, save, toast, many, when, buyer, draw, dialog, confirmBox, download, head, empty, jobBox, runJob, ready, ping, how, addBuyer, companyBox, inp, canMail, engine, api, DAY, box };

const KEY = 'buyerdesk.v1', ENGINE = location.hostname === '127.0.0.1' ? '' : 'http://127.0.0.1:8770';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const blank = () => ({ me: {}, cfg: { daily: 10, gap: 60, f1: 3, f2: 7, finder: 'both' }, last: { types: ['Importer', 'Distributor', 'Wholesaler'], count: 10 }, buyers: [], posts: [], enquiries: [], products: [], quotes: [], orders: [], profile: {}, channels: {} });
let S = blank();
try { const old = JSON.parse(localStorage.getItem(KEY)); if (old) S = { ...S, ...old, cfg: { ...S.cfg, ...old.cfg }, last: { ...S.last, ...old.last } }; } catch { /* unreadable data: start fresh */ }
let dirty = false, engine = { on: false, checking: true }, job = null, gToken = null, sending = null, ui = { find: 'auto', box: 'draft', mail: null, view: 'board', q: '', batch: [], list: null, pick: new Set(), queue: [], posts: 'draft', reply: null, quote: null };

function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('This browser is out of space. Download a backup in Settings, then remove old buyers.'); } }
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 4200); }
const many = (n, w, p) => `${n} ${n === 1 ? w : p || w + 's'}`;
const when = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const buyer = id => S.buyers.find(b => b.id === id);
const stageName = s => STAGES.find(x => x[0] === s)?.[1];
const today = () => new Date().setHours(0, 0, 0, 0);
const sentToday = () => S.buyers.flatMap(b => b.mails).filter(m => m.sentAt >= today()).length;
const allMails = () => S.buyers.flatMap(b => b.mails.map(m => ({ b, m })));
const canMail = b => validEmail(b.email) && !b.noContact && b.check !== 'bad';
const waits = m => m.later > Date.now();
const room = () => Math.max(0, S.cfg.daily - sentToday());
const box = k => k === 'due' ? dueMails(S.buyers) : allMails().filter(({ b, m }) => k === 'draft' ? m.step === 0 && m.status === 'draft' : k === 'ready' ? m.step === 0 && m.status === 'approved' && !waits(m) : k === 'later' ? m.step === 0 && m.status === 'approved' && waits(m) : k === 'failed' ? m.status === 'failed' : m.status === 'sent').sort((a, c) => (c.m.sentAt || 0) - (a.m.sentAt || 0));

// ---------- Engine on this computer ----------
async function api(path, body) {
  const r = await fetch(ENGINE + '/api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const d = await r.json(); if (!r.ok || d.error && path !== 'check' && !path.startsWith('job')) throw Error(d.error || 'The engine did not answer.'); return d;
}
async function ping() {
  const before = JSON.stringify(engine);
  try { const d = await api('status'); engine = { on: true, installed: d.installed, signedIn: d.signedIn }; } catch { engine = { on: false }; }
  if (before !== JSON.stringify(engine)) { side(); soft(); }
}
// Redraw in the background only when nobody is in the middle of typing.
function soft() { if (!job && !dirty && !$('#dlg').open && !document.activeElement?.matches('input,textarea,select')) draw(); }
const ready = () => engine.on && engine.signedIn;
async function runJob(kind, path, body, onPart) {
  if (job) { toast('One job is already running. Wait for it to finish.'); return null; }
  job = { kind, steps: [], id: null, began: Date.now() }; draw();
  try {
    job.id = (await api(path, body)).id; let misses = 0;
    for (;;) {
      await new Promise(r => setTimeout(r, 1500));
      let d; try { d = await api('job?id=' + job.id); misses = 0; } catch (e) { if (++misses > 4) throw Error('The engine on this computer stopped. Start it again.'); continue; }
      job.steps = d.steps || []; if (d.partial) onPart?.(d.partial); live();
      if (d.state === 'done') return d.result;
      if (d.state === 'error') throw Error(d.error);
    }
  } catch (e) {
    if (e.message === 'SIGNIN') { engine.signedIn = false; side(); toast('Claude needs you to sign in again. Open Settings.'); } else toast(e.message);
    return null;
  } finally { job = null; side(); draw(); }
}
function jobBox() { return job ? `<section class="card" aria-live="polite"><div class="row between"><h2>${esc(job.kind)}</h2><button class="btn sm" data-do="stop">Stop</button></div><div class="run"><i></i></div><div class="live" id="live">${liveRows()}</div></section>` : ''; }
const liveRows = () => (job.steps.length ? job.steps.slice(-6) : ['Starting']).map(s => `<div>${esc(s)}</div>`).join('');
function live() { const e = $('#live'); if (e) e.innerHTML = liveRows(); }

// ---------- Buyers ----------
function addBuyer(x, source) {
  const old = isKnown(S.buyers, x);
  if (old) { for (const k of ['email', 'website', 'type', 'why', 'city', 'phone', 'contact']) if (!old[k] && x[k]) { old[k] = x[k]; if (k === 'email') { old.confirmed = !!x.confirmed; old.emailSource = x.email_source || ''; old.check = ''; } } return null; }
  const b = { id: uid(), company: x.company.trim(), country: x.country || '', city: x.city || '', website: safeUrl(x.website), email: validEmail(x.email) ? x.email.toLowerCase() : '', emailSource: safeUrl(x.email_source), confirmed: !!x.confirmed, type: x.type || '', why: x.why || '', contact: x.contact || '', phone: x.phone || '', product: x.product || '', source, stage: 'new', added: Date.now(), check: '', mails: [] };
  S.buyers.unshift(b); return b;
}
async function checkEmails(list) {
  for (const b of list.filter(b => b.email && !b.check)) {
    try {
      if (S.cfg.reoon && engine.on) {
        const d = await api('check', { email: b.email, key: S.cfg.reoon });
        if (d.error) { toast(d.error); return; }
        b.check = ['safe', 'valid'].includes(d.status) ? 'good' : ['invalid', 'disabled', 'disposable', 'spamtrap'].includes(d.status) ? 'bad' : 'risky';
      } else {
        const d = await (await fetch('https://dns.google/resolve?type=MX&name=' + encodeURIComponent(b.email.split('@')[1]))).json();
        b.check = d.Answer?.some(a => a.type === 15 && !/^\d+ \.$/.test(a.data)) ? 'domain' : d.Status === 3 || d.Status === 0 ? 'bad' : '';
      }
    } catch { /* leave it unchecked */ }
  }
  save(); soft();
}
const emailNote = b => !b.email ? `<span class="small" style="margin-bottom:6px">${b.looked ? 'No email found' : 'No email yet'}</span><button class="btn sm" data-do="mailOne" data-id="${b.id}" ${job ? 'disabled' : ''}>${b.looked ? 'Try again' : 'Find email'}</button>` : `${esc(b.email)}<span class="small">${b.check === 'bad' ? '<span class="bad">This address cannot receive email</span>' : b.check === 'good' ? 'Mailbox checked' : b.check === 'risky' ? 'Might fail' : b.finder === 'Hunter' ? 'Found by Hunter' : b.confirmed ? `Printed on <a href="${esc(b.emailSource || b.website)}" target="_blank" rel="noopener noreferrer">their website</a>` : b.source === 'List' ? 'From your list' : 'Not confirmed on their website'}</span>`;

async function findBuyers() {
  const { product } = S.me, { country, types, count } = S.last; ui.batch = [];
  const exclude = S.buyers.filter(b => b.country === country).map(b => b.company);
  const take = part => { for (const x of part) { const b = addBuyer({ ...x, country, product: '' }, 'Claude search'); if (b) ui.batch.push(b.id); } save(); const t = $('#found'); if (t) t.innerHTML = foundBox(); };
  const res = await runJob(`Finding buyers in ${country}`, 'find', { product, country, types, count, exclude }, take);
  if (res) { take(res.buyers); toast(ui.batch.length ? `${many(ui.batch.length, 'new buyer')} found.` : 'No new buyers this time. Try another buyer type or country.'); }
  draw(); checkEmails(ui.batch.map(buyer).filter(Boolean));
}
async function mapSearch() {
  const { product } = S.me, { country } = S.last; ui.batch = [];
  const words = product.toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 3 && !['from', 'with', 'products', 'quality', 'indian', 'india'].includes(w)).map(w => w.replace(/(es|s)$/, '')).slice(0, 4);
  if (!words.length) return toast('Use a simpler product name for the map search.');
  job = { kind: `Searching the map of ${country}`, steps: ['Asking OpenStreetMap'] }; draw();
  try {
    const q = `[out:json][timeout:50];area["name:en"="${country}"]["admin_level"="2"]->.a;(nwr["name"~"${words.join('|')}",i][~"^(shop|office|craft|industrial|wholesale)$"~"."](area.a););out center tags 60;`;
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: q }) });
    if (!r.ok) throw Error('The free map service is busy. Try again in a minute.');
    for (const { tags: t } of (await r.json()).elements) {
      const name = t['name:en'] || t.name; if (!name || ui.batch.length >= S.last.count) continue;
      const mail = t.email || t['contact:email'] || '', b = addBuyer({ company: name, country, city: t['addr:city'] || '', website: t.website || t['contact:website'], email: mail.split(';')[0].trim(), phone: t.phone || t['contact:phone'], type: t.shop === 'wholesale' || t.wholesale ? 'Wholesaler' : '' }, 'Map');
      if (b) ui.batch.push(b.id);
    }
    save(); toast(ui.batch.length ? `${many(ui.batch.length, 'company', 'companies')} found on the map.` : 'Nothing on the map matched. Try the Claude search.');
  } catch (e) { toast(e.message === 'Failed to fetch' ? 'The map service could not be reached. Try again in a minute.' : e.message); }
  job = null; draw(); checkEmails(ui.batch.map(buyer).filter(Boolean));
}
async function findEmails(list) {
  list = list.filter(b => !b.email).slice(0, 25); if (!list.length) return;
  const way = S.cfg.finder, had = list.length;
  const take = part => { for (const x of part) { const b = buyer(x.id); if (!b) continue; if (!b.email && validEmail(x.email)) { b.email = x.email.toLowerCase(); b.emailSource = safeUrl(x.email_source); b.confirmed = !!x.confirmed; b.finder = ''; b.check = ''; } b.website ||= safeUrl(x.website); b.type ||= x.type || ''; b.why ||= x.why || ''; } save(); };
  let ok = true;
  if (way !== 'hunter' && ready()) { const r = await runJob(had === 1 ? `Looking for the email of ${list[0].company}` : `Looking for ${many(had, 'email')}`, 'enrich', { buyers: list.map(({ id, company, country, website }) => ({ id, company, country, website })) }, take); if (r) take(r.buyers); else ok = false; }
  let noSite = 0;
  if (ok && way !== 'claude' && S.cfg.hunter && engine.on) for (const b of list.filter(b => !b.email)) {
    if (!b.website) { noSite++; continue; }
    try { const d = await api('hunter', { domain: domain(b.website), key: S.cfg.hunter }); if (d.email) Object.assign(b, { email: d.email, emailSource: safeUrl(d.source), contact: b.contact || d.name || '', confirmed: false, finder: 'Hunter', check: '' }); } catch (e) { toast(e.message); ok = false; break; }
  }
  if (ok) for (const b of list) if (!b.email) b.looked = Date.now();
  save(); draw(); const n = list.filter(b => b.email).length;
  if (ok || n) toast(had === 1 ? n ? `Email found for ${list[0].company}.` : noSite ? 'Hunter needs the company website. Open the buyer and check it.' : 'No published email found for this company.' : `${n} of ${had} emails found.`);
  checkEmails(list);
}
function setMails(b, m) {
  b.mails = [[m.subject, m.body, 0], ['Re: ' + m.subject, m.follow1, 1], ['Re: ' + m.subject, m.follow2, 2]].filter(x => x[1]).map(([subject, body, step]) => ({ id: uid(), step, subject, body, reason: step ? '' : m.reason || '', status: 'draft' }));
}
async function writeMails(list, plain) {
  list = list.filter(b => canMail(b) && !b.mails.some(m => m.sentAt)).slice(0, 50); if (!list.length) return toast('These buyers have no usable email yet.');
  if (!S.me.name || !S.me.company) return companyBox(() => writeMails(list, plain));
  const take = part => { for (const m of part) { const b = buyer(m.id); if (b && m.subject && m.body && !b.mails.length) setMails(b, m); } save(); };
  if (plain) take(list.map(b => ({ id: b.id, ...plainMail(b, S.me) })));
  else { list.forEach(b => b.mails = []); const r = await runJob(`Writing ${many(list.length, 'email')}`, 'write', { me: S.me, buyers: list }, take); if (r) take(r.mails); }
  if (list.some(b => b.mails.length)) { ui.box = 'draft'; ui.mail = null; location.hash = 'emails'; draw(); }
}

// ---------- Gmail ----------
const gmail = async (path, opt = {}) => {
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/' + path, { ...opt, headers: { Authorization: 'Bearer ' + gToken.t, 'Content-Type': 'application/json' } });
  if (r.status === 401) { gToken = null; side(); throw Error('Gmail signed out. Connect it again.'); }
  const d = await r.json(); if (!r.ok) throw Error(d.error?.message || 'Gmail did not accept this.'); return d;
};
const gOn = () => gToken && gToken.until > Date.now();
async function connectGmail() {
  if (!S.cfg.gmailId) { location.hash = 'settings'; return toast('Add your Google client ID first.'); }
  if (!window.google?.accounts) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => no(Error('Google could not be reached.')); document.head.append(s); });
  return new Promise((ok, no) => google.accounts.oauth2.initTokenClient({
    client_id: S.cfg.gmailId, scope: 'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly', login_hint: S.me.email || '',
    error_callback: () => no(Error('Gmail was not connected.')),
    callback: async r => {
      if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/gmail.send', 'https://www.googleapis.com/auth/gmail.readonly')) return no(Error('Gmail needs both permissions: send, and read replies.'));
      gToken = { t: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 };
      try { const p = await gmail('profile'); gToken.email = p.emailAddress; S.cfg.gmailOnce = p.emailAddress; save(); side(); draw(); ok(); readReplies(); } catch (e) { no(e); }
    }
  }).requestAccessToken());
}
function markSent(b, m, extra = {}) {
  Object.assign(m, { status: 'sent', sentAt: Date.now(), error: '' }, extra);
  if (b.stage === 'new') b.stage = 'contacted';
  const next = b.mails.find(x => x.step === m.step + 1); if (next) next.dueAt = m.sentAt + (m.step ? S.cfg.f2 - S.cfg.f1 : S.cfg.f1) * DAY;
  save();
}
async function sendOne(b, m) {
  const first = b.mails.find(x => x.step === 0), track = S.cfg.tracker && S.cfg.trackerKey;
  const raw = rawMail({ from: gToken.email, name: S.me.name, to: b.email, subject: m.subject, text: fullBody(m, S.me), pixel: track ? `${S.cfg.tracker.replace(/\/$/, '')}/p/${m.id}.gif` : '', replyTo: m.step ? first.rfcId : '' });
  const d = await gmail('messages/send', { method: 'POST', body: JSON.stringify({ raw, ...(m.step && first.threadId ? { threadId: first.threadId } : {}) }) });
  markSent(b, m, { threadId: d.threadId, msgId: d.id, tracked: !!track });
  if (!m.step) try { const g = await gmail(`messages/${d.id}?format=metadata&metadataHeaders=Message-ID`); m.rfcId = g.payload.headers.find(h => /^message-id$/i.test(h.name))?.value || ''; save(); } catch { /* follow-up still lands in the same thread */ }
}
async function sendAll(list) {
  if (sending) return;
  if (!gOn()) { try { await connectGmail(); } catch (e) { return toast(e.message); } }
  const left = room(); if (left <= 0) return toast(`You have reached today's limit of ${S.cfg.daily}. The rest can go tomorrow.`);
  list = list.slice(0, left); sending = { done: 0, total: list.length, stop: false }; let errors = 0; draw();
  for (const { b, m } of list) {
    if (sending.stop) break;
    if (m.status !== 'approved' || !canMail(b) || b.replyAt) continue;
    try { await sendOne(b, m); sending.done++; errors = 0; } catch (e) {
      if (!gToken) { toast(e.message); break; }
      m.error = e.message; m.status = 'failed'; save(); if (++errors >= 3) { toast('Three emails failed in a row, so sending has stopped.'); break; }
    }
    draw();
    for (let i = 0; i < S.cfg.gap && !sending.stop && sending.done < sending.total; i++) await new Promise(r => setTimeout(r, 1000));
  }
  const n = sending.done; sending = null; ui.pick.clear(); draw(); toast(`${many(n, 'email')} sent.`);
}
function openGmail(b, m) {
  window.open('https://mail.google.com/mail/?' + new URLSearchParams({ view: 'cm', fs: 1, to: b.email, su: m.subject, body: fullBody(m, S.me) }), '_blank', 'noopener');
  dialog(`<h2>Did you send the email to ${esc(b.company)}?</h2><p class="soft">It opened in Gmail with everything filled in. Press Send there, then come back here.${ui.queue.length ? ` ${many(ui.queue.length, 'more email')} after this.` : ''}</p><div class="row"><button class="btn main" data-do="sentYes" data-id="${m.id}">${ui.queue.length ? 'Yes, open the next one' : 'Yes, I sent it'}</button><button class="btn" data-do="close">Not yet</button></div>`);
}
async function readReplies() {
  if (!gOn()) return; let n = 0;
  for (const b of S.buyers.filter(b => !b.replyAt && b.mails.some(m => m.threadId))) {
    const first = b.mails.find(m => m.threadId);
    try {
      const t = await gmail(`threads/${first.threadId}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Auto-Submitted`);
      for (const g of t.messages || []) {
        const h = k => g.payload.headers.find(x => x.name.toLowerCase() === k)?.value || '', from = h('from').toLowerCase();
        if (from.includes(gToken.email.toLowerCase())) continue;
        if (/mailer-daemon|postmaster/.test(from)) { if (b.bounceId === g.id) continue; b.bounceId = g.id; const m = b.mails.filter(m => m.status === 'sent').at(-1); if (m) { m.status = 'failed'; m.error = 'The address did not accept the email.'; b.check = 'bad'; } continue; }
        if (/^auto-(replied|generated)/i.test(h('auto-submitted')) || /out of office|automatic reply/i.test(h('subject'))) continue;
        gotReply(b, +g.internalDate, new DOMParser().parseFromString(g.snippet || '', 'text/html').body.textContent); n++; break;
      }
    } catch (e) { if (!gToken) return; }
  }
  await readSeen(); save(); if (n) toast(`${many(n, 'new reply', 'new replies')}.`);
  soft();
}
function gotReply(b, at, text) { b.answeredAt = 0; b.replyAt = at; b.replyText = text || ''; if (['new', 'contacted'].includes(b.stage)) b.stage = 'talking'; }
async function readSeen() {
  const { tracker, trackerKey } = S.cfg; if (!tracker || !trackerKey) return false;
  const ms = allMails().map(x => x.m).filter(m => m.tracked && !m.seenAt && m.status === 'sent');
  for (let i = 0; i < ms.length || i === 0; i += 40) {
    const r = await fetch(tracker.replace(/\/$/, '') + '/seen', { method: 'POST', headers: { Authorization: 'Bearer ' + trackerKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ms.slice(i, i + 40).map(m => m.id) }) });
    if (!r.ok) return false; const d = await r.json(); for (const m of ms) if (d[m.id]) m.seenAt = Date.parse(d[m.id]);
  }
  save(); return true;
}

// ---------- Screens ----------
const SECTIONS = [['today', 'Dashboard', []],
  ['outbound', 'Outbound', [['outbound', 'Overview'], ['find', 'Find buyers'], ['emails', 'Emails'], ['replies', 'Replies'], ['buyers', 'Buyers'], ['quotes', 'Quotations'], ['orders', 'Samples and orders']]],
  ['inbound', 'Inbound', [['inbound', 'Overview'], ['profile', 'Company profile'], ['posts', 'Posts'], ['channels', 'Social accounts'], ['products', 'Product page'], ['enquiries', 'Enquiries']]]];
const TITLES = Object.fromEntries([['today', 'Dashboard'], ['settings', 'Settings'], ...SECTIONS.flatMap(s => s[2].map(([k, n]) => [k, n === 'Overview' ? s[1] : n]))]);
const route = () => { const k = location.hash.slice(1); return TITLES[k] ? k : 'today'; };
const section = () => SECTIONS.find(s => s[0] === route() || s[2].some(p => p[0] === route()));
function side() {
  const at = route(), sec = section(), nums = { emails: box('draft').length + box('ready').length + box('due').length, buyers: S.buyers.length, replies: waiting().length, posts: S.posts.filter(p => p.status === 'draft').length + postsDue().length, enquiries: newEnquiries().length };
  $('#sections').innerHTML = SECTIONS.map(s => `<a href="#${s[0]}" ${s === sec ? 'aria-current="true"' : ''}>${s[1]}</a>`).join('');
  $('#shell').classList.toggle('solo', !sec?.[2].length);
  $('#nav').innerHTML = (sec?.[2] || []).map(([k, n]) => `<a href="#${k}" ${at === k ? 'aria-current="page"' : ''}>${n}${nums[k] ? `<span class="n">${nums[k]}</span>` : ''}</a>`).join('');
  $('#link').innerHTML = (ready() ? '<span>Claude is on</span>' : engine.on ? '<span>Claude needs sign-in</span><button class="btn sm" data-do="login">Sign in</button>' : engine.checking ? '<span>Checking Claude</span>' : '<span>Claude is off</span><button class="btn sm" data-do="how">Turn on</button>') + `<a href="#settings" ${at === 'settings' ? 'aria-current="page"' : ''}>Settings</a>`;
}
function draw() {
  dirty = false;
  const y = scrollY, k = route(), focus = document.activeElement?.dataset.pick, lists = $$('.mlist').map(e => e.scrollTop);
  $('#main').innerHTML = { today: pToday, find: pFind, emails: pEmails, buyers: pBuyers, settings: pSettings, outbound: outboundHome, inbound: inboundHome, ...MP }[k](); side();
  document.title = `${TITLES[k]} · Buyer Desk`; if (focus) $(`[data-pick="${focus}"]`)?.focus({ preventScroll: true }); $$('.mlist').forEach((e, i) => e.scrollTop = lists[i] || 0); scrollTo(0, y);
}
const head = (h, p = '', b = '') => `<header class="top"><div><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</div>${b}</header>`;
const empty = (h, p, b = '') => `<div class="card empty"><h2>${h}</h2><p>${p}</p>${b}</div>`;

function pToday() {
  const c = counts(S.buyers), d = box('draft').length, r = box('ready').length, due = box('due').length, noMail = S.buyers.filter(b => !b.email && b.stage === 'new').length, idle = S.buyers.filter(b => canMail(b) && !b.mails.length && !b.replyAt).length, talk = S.buyers.filter(b => ['talking', 'sample'].includes(b.stage)).sort((a, b) => (b.replyAt || 0) - (a.replyAt || 0));
  const today = newEnquiries().length, answers = waiting().length, late = postsDue().length, week = Date.now() - 7 * DAY;
  const todo = [
    answers && [`Answer ${many(answers, 'buyer reply', 'buyer replies')}`, 'They wrote back and are waiting', 'goReplies', 'Open'],
    today && [`Look at ${many(today, 'new enquiry', 'new enquiries')}`, 'People who came to you', 'goEnquiries', 'Open'],
    d && [`Read ${many(d, 'email')}`, 'Written and waiting for your approval', 'goDraft', 'Read'],
    r && [`Send ${many(r, 'approved email')}`, `${Math.max(0, S.cfg.daily - sentToday())} can still go out today`, 'goReady', 'Send'],
    due && [`Send ${many(due, 'follow-up')}`, 'These buyers have not replied yet', 'goDue', 'Open'],
    idle && [`Write to ${many(idle, 'buyer')}`, 'They have an email but nothing written yet', 'writeIdle', 'Write'],
    noMail && [`Find ${many(noMail, 'missing email')}`, 'We have the company but not the address', 'mailIdle', 'Find'],
    !S.buyers.length && ['Find your first buyers', 'Give a product and a country', 'goFind', 'Start'],
    ...inboundTodo()].filter(Boolean);
  const parts = [['replied', 'Replied'], ['seen', 'Seen, no reply'], ['unseen', 'Not seen yet'], ['unknown', 'Seen not tracked'], ['failed', 'Failed']].filter(([k]) => c[k] || !['unseen', 'unknown'].includes(k) || (k === 'unseen') === !!S.cfg.tracker);
  const top = Math.max(1, ...STAGES.map(([k]) => S.buyers.filter(b => b.stage === k).length));
  const say = talk.length ? `${many(talk.length, 'buyer')} ${talk.length === 1 ? 'is' : 'are'} talking to you` : c.sent ? `${many(c.sent, 'email')} sent, waiting for replies` : d ? `${many(d, 'email')} ready for you to read` : S.buyers.length ? `${many(S.buyers.length, 'buyer')} on your list` : 'Everything you send out and everything that comes in, on one page.';
  return head('Dashboard', say, '<a class="btn main" href="#find">Find buyers</a>') + `<div class="stack">${jobBox()}
  <div class="split"><section class="card"><div class="row between"><div><h2><a href="#outbound">Outbound</a></h2><p class="soft">${c.sent ? `${many(c.sent, 'email')} sent to ${many(c.contacted, 'buyer')}` : 'No emails sent yet'}</p></div>${gOn() ? '<button class="btn sm" data-do="refresh">Check for replies</button>' : ''}</div>
  ${c.sent ? `<div class="bar" role="img" aria-label="${parts.map(([k, n]) => `${n} ${c[k]}`).join(', ')}">${parts.filter(([k]) => c[k]).map(([k]) => `<i class="c-${k}" style="flex:${c[k]}"></i>`).join('')}</div>` : '<p class="soft" style="margin:6px 0 18px">Once you send, every email is counted in one of these groups.</p>'}
  <div class="key">${parts.map(([k, n]) => `<button data-do="status" data-k="${k}"><b>${c[k]}</b><span><i class="c-${k}"></i>${n}</span></button>`).join('')}</div>${c.unknown && !S.cfg.tracker ? '<p class="small soft" style="margin-top:14px">To know who opened your email, connect seen tracking in <a href="#settings">Settings</a>.</p>' : ''}<p class="week">Last 7 days: ${many(allMails().filter(x => x.m.sentAt > week).length, 'email')} sent, ${many(S.buyers.filter(b => b.replyAt > week && b.mails.some(m => m.sentAt)).length, 'reply', 'replies')}, ${many(S.buyers.filter(b => b.added > week).length, 'buyer')} added</p></section>${inboundCard()}</div>
  <div class="split"><section class="card"><h2>Next for you</h2><div class="todo" style="margin-top:6px">${todo.length ? todo.slice(0, 6).map(([h, p, a, b], i) => `<div><span><h3>${h}</h3><p>${p}</p></span><button class="btn ${i ? '' : 'main'}" data-do="${a}">${b}</button></div>`).join('') : '<div><p>Nothing is waiting. Find more buyers, or come back when a follow-up is due.</p></div>'}</div></section>
  <section class="card"><h2>Pipeline</h2><div style="margin-top:10px">${STAGES.map(([k, n]) => { const x = S.buyers.filter(b => b.stage === k).length; return `<a class="stage" href="#buyers"><span>${n}</span><div><i style="width:${x / top * 100}%"></i></div><span class="n">${x}</span></a>`; }).join('')}</div></section></div>
  ${talk.length ? `<section><h2 style="margin-bottom:12px">Buyers talking to you</h2>${table(talk.slice(0, 8), true)}</section>` : ''}</div>`;
}
function findForm() {
  const m = S.me, l = S.last, dis = job ? 'disabled' : '';
  return `<form class="card form" data-form="find"><label class="w3">What do you export?<input name="product" required maxlength="160" value="${esc(m.product)}" placeholder="Toughened glass"></label>
  <label class="w3">Which country?<input name="country" required list="countries" autocomplete="off" value="${esc(l.country)}" placeholder="United Arab Emirates"></label><datalist id="countries">${COUNTRIES.map(c => `<option value="${c}">`).join('')}</datalist>
  <fieldset class="w6" style="border:0;padding:0;margin:0"><legend class="lab" style="margin-bottom:9px">Which kind of buyer?</legend><div class="types">${TYPES.map(([t, d]) => `<label title="${d}"><input type="checkbox" name="types" value="${t}" ${l.types.includes(t) ? 'checked' : ''}>${t}</label>`).join('')}</div></fieldset>
  <label class="w3">Your email<input name="email" type="email" required value="${esc(m.email)}" placeholder="you@yourcompany.com"></label><label class="w3">How many buyers?<select name="count">${[5, 10, 25, 50].map(n => `<option ${n === +l.count ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <div class="w6 row"><button class="btn main big" ${dis}>Find buyers</button><button class="btn big" name="how" value="map" ${dis}>Quick map search</button></div>
  <p class="w6 small soft">${ready() ? 'Find buyers searches the web and reads each company\'s website, so 10 buyers take about 3 to 6 minutes. ' : engine.checking ? '' : 'Find buyers needs Claude, which is off right now. '}Quick map search is free and fast but rarely has emails.</p></form>`;
}
function foundBox() {
  const list = ui.batch.map(buyer).filter(Boolean); if (!list.length) return '';
  const w = list.filter(b => canMail(b) && !b.mails.length && !b.replyAt), no = list.filter(b => !b.email);
  return `<section class="stack" style="gap:14px"><div class="row between"><h2>${many(list.length, 'buyer')} added</h2><div class="row">${no.length ? `<button class="btn" data-do="mailBatch" ${job ? 'disabled' : ''}>Find ${many(no.length, 'missing email')}</button>` : ''}${w.length ? `<button class="btn main" data-do="writeBatch" ${job ? 'disabled' : ''}>Write ${many(w.length, 'email')}</button>` : ''}</div></div>${table(list)}</section>`;
}
function pFind() {
  const tab = (k, n) => `<button role="tab" aria-selected="${ui.find === k}" data-do="findTab" data-k="${k}">${n}</button>`;
  return head('Find buyers', 'Search by product and country, or bring a list you already have.') + `<div class="tabs" role="tablist">${tab('auto', 'Find for me')}${tab('list', 'Upload a list')}</div><div class="stack">${jobBox()}${ui.find === 'auto' ? findForm() : pUpload()}${STRICT.includes(S.last.country) && ui.find === 'auto' ? `<p class="note warn">${esc(S.last.country)} usually requires permission before a business sends cold email. Check the rule before you send.</p>` : ''}<div id="found">${foundBox()}</div></div>`;
}
function pUpload() {
  const l = ui.list;
  if (!l) return `<div class="drop" id="drop"><h2>Drop your buyer list here</h2><p class="soft">Excel or CSV from Volza, The Dollar Business, a trade fair, or your own sheet.</p><button class="btn main" data-do="pick">Choose a file</button><input id="file" type="file" accept=".csv,.xlsx,.tsv,.txt" hidden><p class="small soft">The file is read in this browser and is not uploaded anywhere.</p></div>
  <form class="card stack" data-form="paste"><label>Or paste from a sheet<small>Include the heading row.</small><textarea name="t" rows="4" placeholder="Company, Email, Country"></textarea></label><div><button class="btn">Read this list</button></div></form>`;
  const got = rowsToBuyers(l.rows.slice(l.h + 1), l.map, l.country), fresh = got.filter(b => !isKnown(S.buyers, b)), no = fresh.filter(b => !b.email).length;
  return `<section class="card stack"><div><h2>${esc(l.name)}</h2><p class="soft">${many(got.length, 'company', 'companies')} in ${many(l.rows.length - l.h - 1, 'row')}. ${got.length - fresh.length ? `${got.length - fresh.length} already on your list. ` : ''}${no ? `${no} have no email, and Buyer Desk can look for those.` : ''}</p></div>
  <form class="form" data-form="map">${FIELDS.map(([f, n]) => `<label>${n}<select name="${f}"><option value="-1">Not in this list</option>${l.rows[l.h].map((h, i) => `<option value="${i}" ${l.map[f] === i ? 'selected' : ''}>${esc(h || 'Column ' + (i + 1))}</option>`).join('')}</select></label>`).join('')}</form>
  ${l.map.country < 0 ? `<label>Which country are these buyers in?<input id="lcountry" list="countries2" value="${esc(l.country)}"></label><datalist id="countries2">${COUNTRIES.map(c => `<option value="${c}">`).join('')}</datalist>` : ''}
  <div class="scroll"><table><thead><tr><th>Company</th><th>Email</th><th>Country</th><th>What they buy</th></tr></thead><tbody>${got.slice(0, 5).map(b => `<tr><td>${esc(b.company)}</td><td>${esc(b.email) || '<span class="soft">None</span>'}</td><td>${esc(b.country)}</td><td>${esc(b.product.slice(0, 90))}</td></tr>`).join('') || '<tr><td colspan="4">Choose which column holds the company name.</td></tr>'}</tbody></table></div>
  <div class="row"><button class="btn main big" data-do="import" ${fresh.length ? '' : 'disabled'}>Add ${many(Math.min(fresh.length, 2000), 'buyer')}</button><button class="btn big" data-do="dropList">Choose another file</button></div></section>`;
}
function table(list, talk) {
  return `<div class="scroll"><table><thead><tr><th>Company</th><th>Type</th><th>${talk ? 'Their reply' : 'Email'}</th><th>Stage</th></tr></thead><tbody>${list.map(b => `<tr><td><button class="name" data-do="buyer" data-id="${b.id}">${esc(b.company)}</button><span class="small">${esc([b.city, b.country].filter(Boolean).join(', '))}</span></td><td>${esc(b.type) || '<span class="soft">Unknown</span>'}</td><td>${talk ? esc(b.replyText || 'You marked this as replied').slice(0, 160) : emailNote(b)}</td><td><span class="pill ${b.stage === 'new' ? 'off' : ''}">${stageName(b.stage)}</span></td></tr>`).join('')}</tbody></table></div>`;
}
function pEmails() {
  const tabs = [['draft', 'To read'], ['ready', 'Ready to send'], ['later', 'Later'], ['due', 'Follow-ups due'], ['sent', 'Sent'], ['failed', 'Failed']], list = box(ui.box), cur = list.find(x => x.m.id === ui.mail) || list[0], k = ui.box, n = picked().length;
  if (!allMails().length) return head('Emails') + jobBox() + empty('No emails written yet', 'Find some buyers first. Then Buyer Desk writes one personal email for each.', '<a class="btn main" href="#find">Find buyers</a>');
  const act = sending ? `<div class="row"><span>Sending ${sending.done} of ${sending.total}. Keep this page open.</span><button class="btn" data-do="stopSend">Stop</button></div>` : n ? k === 'draft' ? `<button class="btn main" data-do="approvePicked">Approve ${n}</button>` : k === 'later' ? `<button class="btn main" data-do="nowPicked">Move ${n} to Ready</button>` : ['ready', 'due'].includes(k) ? `<div class="row"><button class="btn" data-do="laterPicked">Send later</button><button class="btn main" data-do="sendPicked">Send ${n} now</button></div>` : '' : k === 'draft' && list.length > 1 ? `<button class="btn" data-do="approveAll">Approve all ${list.length}</button>` : '';
  const canPick = ['draft', 'ready', 'later', 'due'].includes(k) && !sending, left = room();
  const quota = ['ready', 'due'].includes(k) ? `<section class="quota"><div><b>${left ? `${left} of ${S.cfg.daily} emails left today` : 'Today\'s limit is reached'}</b><span>${esc(gToken?.email || S.me.email || 'Your inbox')}: ${sentToday()} sent today${n ? `, ${n} ticked` : ''}</span></div><div class="meter" role="img" aria-label="${sentToday()} sent, ${n} ticked, limit ${S.cfg.daily}"><i style="width:${Math.min(100, sentToday() / S.cfg.daily * 100)}%"></i><i class="t" style="width:${Math.min(100, n / S.cfg.daily * 100)}%"></i></div><a href="#settings">Change limit</a></section>` : '';
  let right = '';
  if (cur) {
    const { b, m } = cur, edit = ['draft', 'approved', 'failed'].includes(m.status) && !m.sentAt;
    right = `<div class="read"><div><button class="txt" data-do="buyer" data-id="${b.id}" style="font-size:17px">${esc(b.company)}</button><p class="soft small">${esc([b.type, b.country, b.email].filter(Boolean).join(' · '))}</p></div>
    ${m.reason ? `<p class="note">${esc(m.reason)}</p>` : ''}${m.error ? `<p class="note warn">${esc(m.error)}</p>` : ''}
    ${edit ? `<label>Subject<input data-edit="subject" data-id="${m.id}" value="${esc(m.subject)}"></label><label>Message<textarea data-edit="body" data-id="${m.id}">${esc(m.body)}</textarea></label>` : `<h2>${esc(m.subject)}</h2><div style="white-space:pre-wrap">${esc(m.body)}</div>`}
    ${edit && risks(m.body).length ? `<div class="note warn"><b>Check before this goes out</b>${risks(m.body).map(x => `<br>${esc(x)}`).join('')}</div>` : ''}<p class="sig">${esc(signature(S.me))}</p>
    ${m.step === 0 && !m.sentAt && b.mails.length > 1 ? `<details class="hist"><summary>${many(b.mails.length - 1, 'follow-up')} if they do not reply</summary>${b.mails.slice(1).map(f => `<label style="margin-top:14px">After ${f.step === 1 ? S.cfg.f1 : S.cfg.f2} days<textarea style="min-height:110px" data-edit="body" data-id="${f.id}">${esc(f.body)}</textarea></label>`).join('')}</details>` : ''}
    <div class="row">${m.status === 'draft' ? `<button class="btn main" data-do="approve" data-id="${m.id}">Approve</button><button class="btn" data-do="skip" data-id="${m.id}">Don't write to them</button>` : ''}
    ${m.status === 'approved' ? (S.cfg.gmailId ? `<button class="btn main" data-do="sendThis" data-id="${m.id}" ${sending ? 'disabled' : ''}>Send this one</button>` : `<button class="btn main" data-do="openGmail" data-id="${m.id}">Open in Gmail</button>`) : ''}
    ${m.status === 'sent' ? `<span class="soft">Sent ${when(m.sentAt)}. ${b.replyAt ? 'They replied.' : m.seenAt ? 'Seen ' + when(m.seenAt) + '.' : m.tracked ? 'Not seen yet.' : ''}</span>${b.replyAt ? '' : `<button class="btn" data-do="replied" data-id="${b.id}">They replied</button>`}<button class="btn" data-do="failed" data-id="${m.id}">It bounced</button>` : ''}
    ${m.status === 'failed' && !m.sentAt ? `<button class="btn" data-do="retry" data-id="${m.id}">Try again</button>` : ''}</div></div>`;
  }
  return head('Emails', k === 'draft' ? 'Nothing is sent until you approve it.' : ['ready', 'due'].includes(k) ? `Tick who should get an email now.${S.cfg.gmailId ? '' : ' Until you connect Gmail, each email opens in Gmail already written and you press Send.'}` : '', act) + jobBox() + `<div class="tabs" role="tablist" ${job ? 'style="margin-top:20px"' : ''}>${tabs.map(([t, n]) => `<button role="tab" aria-selected="${t === k}" data-do="box" data-k="${t}">${n} <span class="n">${box(t).length}</span></button>`).join('')}</div>` +
    (cur ? quota + `<div class="mail"><div class="mlist">${canPick ? `<div class="pickall"><span>${n ? `${n} ticked` : k === 'draft' ? 'Tick the ones to approve' : k === 'later' ? 'Tick the ones to bring back' : 'Tick who to send to'}</span><button class="txt" data-do="pickAll">${n ? 'Clear' : 'Tick all'}</button></div>` : ''}${list.slice(0, 300).map(({ b, m }) => `<div class="mrow">${canPick ? `<label class="tick"><input type="checkbox" data-pick="${m.id}" aria-label="Tick ${esc(b.company)}" ${ui.pick.has(m.id) ? 'checked' : ''}></label>` : ''}<button data-do="mail" data-id="${m.id}" ${m === cur.m ? 'aria-current="true"' : ''}><b>${esc(b.company)}</b><span>${m.step ? 'Follow-up ' + m.step + ': ' : ''}${esc(m.subject)}</span>${k === 'later' ? `<span>Back on ${when(m.later)}</span>` : ''}</button></div>`).join('')}</div>${right}</div>` : empty(...{ draft: ['You have read everything', 'New emails appear here after they are written.'], later: ['Nothing saved for later', 'Tick emails under Ready to send and choose Send later.'], ready: ['Nothing is waiting to be sent', 'Approve an email and it moves here.'], due: ['No follow-ups due today', `A follow-up appears here ${S.cfg.f1} days after an email, if the buyer has not replied.`], sent: ['Nothing sent yet', 'Emails move here as soon as they go out.'], failed: ['No failed emails', 'If an address does not work, the email shows up here.'] }[k]));
}
function pBuyers() {
  const q = ui.q.toLowerCase(), list = S.buyers.filter(b => !q || [b.company, b.country, b.type, b.email, b.city].join(' ').toLowerCase().includes(q));
  const body = ui.view === 'board' ? `<div class="board">${STAGES.map(([k, n]) => { const x = list.filter(b => b.stage === k); return `<section class="col" data-stage="${k}"><h2>${n}<span class="n">${x.length}</span></h2>${x.slice(0, 60).map(b => `<button class="tile" draggable="true" data-do="buyer" data-id="${b.id}"><b>${esc(b.company)}</b><span>${esc([b.type, b.country].filter(Boolean).join(', '))}</span></button>`).join('')}${x.length > 60 ? `<p class="small soft">${x.length - 60} more in the table</p>` : ''}</section>`; }).join('')}</div>` : table(list.slice(0, 300)) + (list.length > 300 ? `<p class="soft small" style="margin-top:10px">Showing the first 300. Search to narrow the list.</p>` : '');
  return head('Buyers', S.buyers.length ? 'Drag a buyer to the next stage, or open one to see everything.' : '', S.buyers.length ? '<button class="btn" data-do="csv">Download list</button>' : '') + (job ? `<div style="margin-bottom:20px">${jobBox()}</div>` : '') + (S.buyers.length ? `<div class="row" style="margin-bottom:18px"><input id="q" type="search" aria-label="Search buyers" placeholder="Search company, country or type" value="${esc(ui.q)}" style="max-width:340px"><button class="btn" data-do="view">${ui.view === 'board' ? 'Show as table' : 'Show as board'}</button></div><div id="blist">${body}</div>` : empty('No buyers yet', 'Search for buyers or upload a list you already have.', '<a class="btn main" href="#find">Find buyers</a>'));
}
const inp = (n, l, v, o = '') => `<label class="w3">${l}<input name="${n}" value="${esc(v)}" ${o}></label>`;
function companyFields() { const m = S.me; return inp('name', 'Your name', m.name, 'required') + inp('company', 'Company', m.company, 'required') + inp('email', 'Your email', m.email, 'type="email" required') + inp('website', 'Website', m.website) + `<label class="w6">What you export<input name="product" value="${esc(m.product)}" required></label><label class="w6">Facts Claude may use about you<small>Sizes, minimum order, certificates you hold, countries you already supply. Only write what is true: Claude uses nothing else.</small><textarea name="facts" rows="4">${esc(m.facts)}</textarea></label><label class="w6">Business address<small>Shown under your emails. Some countries require it.</small><input name="address" value="${esc(m.address)}"></label>`; }
function pSettings() {
  const c = S.cfg, pill = (on, a, b) => `<span class="pill ${on ? '' : 'off'}">${on ? a : b}</span>`;
  return head('Settings') + `<div class="stack"><form class="card stack" data-form="me"><h2>Your company</h2><div class="form">${companyFields()}</div><div><button class="btn main">Save</button></div></form>
  <section class="card"><h2 style="margin-bottom:14px">Connections</h2>
  <div class="conn"><h3>Claude on this computer</h3>${pill(ready(), 'On', engine.on ? 'Sign-in needed' : 'Off')}<p class="full">Finds buyers and writes the emails.</p>${ready() ? '' : `<div class="full">${engine.on ? '<button class="btn" data-do="login">Sign in to Claude</button>' : '<button class="btn" data-do="how">How to turn it on</button>'}</div>`}</div>
  <form class="conn" data-form="gmail"><h3>Gmail</h3>${pill(gOn(), 'Connected', c.gmailId ? 'Ready to connect' : 'Not connected')}<p class="full">Sends approved emails, and picks up replies and failed addresses. Until then, each email opens in Gmail already written.</p><label class="full">Google client ID<input name="gmailId" value="${esc(c.gmailId)}" placeholder="Ends with apps.googleusercontent.com"></label><div class="full row"><button class="btn">Save</button>${c.gmailId ? '<button type="button" class="btn main" data-do="gmail">Connect Gmail</button>' : ''}<a href="https://github.com/sunnychoby-beep/buyer-desk/blob/main/connect/README.md" target="_blank" rel="noopener">Setup steps</a></div></form>
  <form class="conn" data-form="tracker"><h3>Seen tracking</h3>${pill(c.tracker && c.trackerKey, 'Added', 'Not connected')}<p class="full">Shows who opened your email. It is a close guess, because some email apps open messages by themselves or block tracking.</p><label class="full">Tracker address<input name="tracker" type="url" value="${esc(c.tracker)}" placeholder="https://"></label><label class="full">Tracker key<input name="trackerKey" type="password" autocomplete="off" value="${esc(c.trackerKey)}"></label><div class="full"><button class="btn">Save and test</button></div></form>
  <form class="conn" data-form="finder"><h3>Email finder</h3>${pill(c.hunter, 'Hunter added', 'Claude only')}<p class="full">What runs when you press Find email. Claude reads the company's website. Hunter looks the address up in its own database and needs your Hunter key.</p><label class="full">Use<select name="finder">${[['both', 'Claude first, then Hunter'], ['claude', 'Only Claude'], ['hunter', 'Only Hunter']].map(([k, n]) => `<option value="${k}" ${c.finder === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label class="full">Hunter key<input name="hunter" type="password" autocomplete="off" value="${esc(c.hunter)}"></label><div class="full"><button class="btn">Save</button></div></form>
  <form class="conn" data-form="reoon"><h3>Email checking</h3>${pill(c.reoon, 'Added', 'Basic check only')}<p class="full">Without this, Buyer Desk only checks that the address's domain can receive email. A Reoon key checks the mailbox itself.</p><label class="full">Reoon key<input name="reoon" type="password" autocomplete="off" value="${esc(c.reoon)}"></label><div class="full"><button class="btn">Save</button></div></form></section>
  <form class="card stack" data-form="pace"><h2>Sending pace</h2><div class="form">${inp('daily', 'Most emails per day', c.daily, 'type="number" min="1" max="200" required')}${inp('gap', 'Seconds between emails', c.gap, 'type="number" min="20" max="600" required')}${inp('f1', 'First follow-up after (days)', c.f1, 'type="number" min="1" max="30" required')}${inp('f2', 'Second follow-up after (days)', c.f2, 'type="number" min="2" max="60" required')}</div><p class="soft small">A new mailbox should start near 10 a day and grow slowly, or emails land in spam.</p><div><button class="btn">Save</button></div></form>
  <section class="card stack"><div><h2>Your data</h2><p class="soft">Everything is saved in this browser only. Download a backup each week, because clearing the browser removes it.</p></div><div class="row"><button class="btn" data-do="backup">Download backup</button><button class="btn" data-do="restore">Restore a backup</button><input id="bfile" type="file" accept=".json" hidden><button class="txt bad" data-do="wipe">Delete everything</button></div></section></div>`;
}

// ---------- Dialogs ----------
function dialog(h) { const d = $('#dlg'); d.innerHTML = `<div class="dbox">${h}</div>`; if (!d.open) d.showModal(); }
function companyBox(next) { dialog(`<form class="stack" data-form="me2"><div><h2>Who is writing?</h2><p class="soft">Asked once. This goes into every email.</p></div><div class="form">${companyFields()}</div><div class="row"><button class="btn main">Save and continue</button><button type="button" class="btn" data-do="close">Cancel</button></div></form>`); companyBox.next = next; }
function buyerBox(b) {
  const site = safeUrl(b.website);
  dialog(`<div class="row between"><h2 style="font-size:21px">${esc(b.company)}</h2><button class="btn sm" data-do="close">Close</button></div>
  <label>Stage<select data-stage-of="${b.id}">${STAGES.map(([k, n]) => `<option value="${k}" ${b.stage === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  ${b.replyText ? `<p class="note"><b>Their reply:</b> ${esc(b.replyText)}</p>` : ''}
  <dl class="facts"><dt>Type</dt><dd>${esc(b.type) || 'Unknown'}</dd><dt>Place</dt><dd>${esc([b.city, b.country].filter(Boolean).join(', ')) || 'Unknown'}</dd><dt>Website</dt><dd>${site ? `<a href="${esc(site)}" target="_blank" rel="noopener noreferrer">${esc(domain(site))}</a>` : 'Not known'}</dd><dt>Email</dt><dd>${emailNote(b)}</dd>${b.contact ? `<dt>Contact</dt><dd>${esc(b.contact)}</dd>` : ''}${b.phone ? `<dt>Phone</dt><dd>${esc(b.phone)}${/^\s*\+/.test(b.phone) ? ` <a href="https://wa.me/${b.phone.replace(/\D/g, '')}" target="_blank" rel="noopener noreferrer">Open WhatsApp</a>` : ''}</dd>` : ''}${b.why ? `<dt>About them</dt><dd>${esc(b.why)}</dd>` : ''}${b.product ? `<dt>They buy</dt><dd>${esc(b.product)}</dd>` : ''}<dt>Found by</dt><dd>${esc(b.source)}, ${when(b.added)}</dd></dl>
  <form class="stack" data-form="bedit" data-id="${b.id}" style="gap:12px"><label>Email address<input name="email" type="email" value="${esc(b.email)}"></label><label>Your notes<textarea name="notes" rows="3">${esc(b.notes)}</textarea></label><label style="display:flex;align-items:center;gap:10px"><input type="checkbox" name="noContact" ${b.noContact ? 'checked' : ''}>Never email this company</label><div class="row"><button class="btn main">Save</button>${!b.mails.length && canMail(b) ? `<button type="button" class="btn" data-do="writeOne" data-id="${b.id}">Write an email</button>` : ''}<button type="button" class="txt bad" data-do="del" data-id="${b.id}">Remove buyer</button></div></form>
  ${checkList(b)}${b.mails.filter(m => m.sentAt).map(m => `<details class="hist"><summary>${when(m.sentAt)}: ${esc(m.subject)}${m.status === 'failed' ? ' (failed)' : m.seenAt ? ' (seen)' : ''}</summary><pre>${esc(m.body)}</pre></details>`).join('')}`);
}
function confirmBox(h, p, yes, fn) { dialog(`<h2>${h}</h2><p class="soft">${p}</p><div class="row"><button class="btn main" data-do="yes">${yes}</button><button class="btn" data-do="close">Cancel</button></div>`); confirmBox.fn = fn; }
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function useRows(name, rows) { if (rows.length < 2) return toast('This list has no rows under its headings.'); const h = headerRow(rows); ui.batch = []; ui.list = { name, rows, h, map: guessColumns(rows[h]), country: S.last.country || '' }; draw(); }
async function readFile(f) { if (!f) return; try { if (/\.xls$/i.test(f.name)) throw Error('This is an old Excel file. Open it in Excel and save it as .xlsx or .csv.'); useRows(f.name, /\.xlsx$/i.test(f.name) ? await parseXLSX(await f.arrayBuffer()) : parseCSV(await f.text())); } catch (e) { toast(e.message || 'This file could not be read.'); } }
const picked = () => box(ui.box).filter(x => ui.pick.has(x.m.id));
const ymd = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
function nextInQueue() { const id = ui.queue.shift(); const x = id && findMail(id); if (x && x.m.status === 'approved' && canMail(x.b)) openGmail(x.b, x.m); else if (ui.queue.length) nextInQueue(); }
const findMail = id => allMails().find(x => x.m.id === id);
function approve(b) { for (const m of b.mails) if (m.status === 'draft') m.status = 'approved'; }
async function writeChoice(list) { if (!ready()) await ping(); if (ready()) return writeMails(list); dialog(`<h2>Claude is off</h2><p class="soft">With Claude on, every email is written for that one buyer. Without it, Buyer Desk fills in a basic email that you should edit yourself.</p><div class="row"><button class="btn main" data-do="${engine.on ? 'login' : 'how'}">Turn on Claude</button><button class="btn" data-do="yes">Use the basic email</button></div>`); confirmBox.fn = () => writeMails(list, true); }
async function mailChoice(list) {
  if (!ready()) await ping();
  if (S.cfg.finder === 'hunter' && !S.cfg.hunter) { location.hash = 'settings'; return toast('Add your Hunter key under Email finder first.'); }
  ready() || engine.on && S.cfg.hunter && S.cfg.finder !== 'claude' ? findEmails(list) : how();
}
async function blocked() { for (const name of ['loopback-network', 'local-network-access']) try { if ((await navigator.permissions.query({ name })).state === 'denied') return true; } catch { /* older browser */ } return false; }
async function how() {
  if (ENGINE && await blocked()) return dialog(`<h2>Your browser is blocking Claude</h2><p>This page is not allowed to reach the engine on your computer. In Chrome, press the icon to the left of the web address, open <b>Site settings</b>, and allow access to apps on your device. Then reload this page.</p><div class="row"><button class="btn main" data-do="retryEngine">Check again</button><button class="btn" data-do="close">Close</button></div>`);
  dialog(`<h2>Turn on Claude</h2><ol style="margin:0;padding-left:20px;display:grid;gap:9px"><li>On your Mac, double-click <b>Start Buyer Desk</b> in the buyer-desk folder. Keep the small window open.</li><li>Use Chrome. If it asks to let this page reach apps on your device, choose <b>Allow</b>.</li><li>If Claude asks, sign in once.</li></ol><div class="row"><button class="btn main" data-do="retryEngine">Check again</button><button class="btn" data-do="close">Close</button></div>`);
}

const A = {
  close: () => { ui.queue = []; $('#dlg').close(); }, how, yes: () => { $('#dlg').close(); confirmBox.fn?.(); },
  retryEngine: async () => { await ping(); if (engine.on) { $('#dlg').close(); draw(); toast(engine.signedIn ? 'Claude is on.' : 'The engine is on. Now sign in to Claude.'); } else toast('The engine is still off.'); },
  login: async () => { $('#dlg').close(); try { await api('login', {}); toast('A Claude sign-in page is opening in your browser.'); } catch (e) { toast(e.message); } },
  stop: () => job?.id && api('cancel', { id: job.id }).catch(() => { }),
  findTab: e => { ui.find = e.dataset.k; draw(); }, pick: () => $('#file').click(), dropList: () => { ui.list = null; draw(); },
  import: () => { const l = ui.list; ui.batch = []; for (const x of rowsToBuyers(l.rows.slice(l.h + 1), l.map, l.country)) { if (ui.batch.length >= 2000) break; const b = addBuyer(x, 'List'); if (b) ui.batch.push(b.id); } save(); ui.list = null; draw(); toast(`${many(ui.batch.length, 'buyer')} added.`); checkEmails(ui.batch.map(buyer).slice(0, 200)); },
  writeBatch: () => writeChoice(ui.batch.map(buyer).filter(b => b && !b.mails.length)), mailBatch: () => mailChoice(ui.batch.map(buyer).filter(Boolean)),
  mailOne: e => mailChoice([buyer(e.dataset.id)]),
  writeIdle: () => writeChoice(S.buyers.filter(b => canMail(b) && !b.mails.length && !b.replyAt)), mailIdle: () => mailChoice(S.buyers.filter(b => !b.email && b.stage === 'new')),
  writeOne: e => { $('#dlg').close(); writeChoice([buyer(e.dataset.id)]); },
  goFind: () => { location.hash = 'find'; }, goReplies: () => { location.hash = 'replies'; }, goEnquiries: () => { location.hash = 'enquiries'; },
  goDraft: () => { ui.pick.clear(); ui.box = 'draft'; location.hash = 'emails'; }, goReady: () => { ui.pick.clear(); ui.box = 'ready'; location.hash = 'emails'; }, goDue: () => { ui.pick.clear(); ui.box = 'due'; location.hash = 'emails'; },
  status: e => { ui.pick.clear(); ui.box = e.dataset.k === 'failed' ? 'failed' : 'sent'; location.hash = 'emails'; },
  box: e => { ui.box = e.dataset.k; ui.mail = null; ui.pick.clear(); draw(); }, mail: e => { ui.mail = e.dataset.id; draw(); },
  approve: e => { const l = box('draft'), i = l.findIndex(x => x.m.id === e.dataset.id); approve(l[i].b); ui.mail = (l[i + 1] || l[i - 1])?.m.id; save(); draw(); },
  approveAll: () => { const l = box('draft'); confirmBox(`Approve all ${l.length} emails?`, 'You will not read them one by one. They still wait until you press Send.', 'Approve all', () => { l.forEach(x => approve(x.b)); ui.box = 'ready'; save(); draw(); }); },
  skip: e => { const { b } = findMail(e.dataset.id); b.mails = []; b.noContact = true; b.stage = 'lost'; save(); draw(); toast(`${b.company} moved to Closed.`); },
  openGmail: e => { ui.queue = []; const { b, m } = findMail(e.dataset.id); if (sentToday() >= S.cfg.daily) return confirmBox('You have reached today\'s limit', 'Sending more today can push your emails into spam.', 'Send anyway', () => openGmail(b, m)); openGmail(b, m); },
  sentYes: e => { const { b, m } = findMail(e.dataset.id); markSent(b, m); ui.pick.delete(m.id); $('#dlg').close(); ui.mail = null; draw(); nextInQueue(); },
  sendThis: e => sendAll([findMail(e.dataset.id)]),
  sendPicked: () => { const l = picked().slice(0, room()); if (!l.length) return; if (!S.cfg.gmailId) { ui.queue = l.map(x => x.m.id); return nextInQueue(); } confirmBox(`Send ${many(l.length, 'email')} now?`, `To ${esc(l.slice(0, 6).map(x => x.b.company).join(', '))}${l.length > 6 ? ` and ${l.length - 6} more` : ''}. They go out one by one, ${S.cfg.gap} seconds apart. Keep this page open.`, 'Send', () => sendAll(l)); },
  laterPicked: () => { const d = new Date(Date.now() + DAY), day = ymd(d); dialog(`<form class="stack" data-form="later"><div><h2>Send ${many(picked().length, 'email')} later</h2><p class="soft">They wait under Later and come back to Ready to send on this day. You still press Send.</p></div><label>Bring them back on<input type="date" name="day" min="${day}" value="${day}" required></label><div class="row"><button class="btn main">Save for later</button><button type="button" class="btn" data-do="close">Cancel</button></div></form>`); },
  nowPicked: () => { picked().forEach(x => { x.m.later = 0; }); ui.pick.clear(); ui.box = 'ready'; save(); draw(); },
  approvePicked: () => { const l = picked(); confirmBox(`Approve ${many(l.length, 'email')}?`, 'They move to Ready to send. Nothing goes out until you press Send.', 'Approve', () => { l.forEach(x => approve(x.b)); ui.pick.clear(); save(); draw(); }); },
  pickAll: () => { const l = box(ui.box), cap = ['ready', 'due'].includes(ui.box) ? room() : l.length; ui.pick = new Set(ui.pick.size ? [] : l.slice(0, cap).map(x => x.m.id)); draw(); },
  stopSend: () => { sending.stop = true; }, retry: e => { const { m } = findMail(e.dataset.id); m.status = 'approved'; m.error = ''; ui.box = m.step ? 'due' : 'ready'; save(); draw(); },
  replied: e => { const b = buyer(e.dataset.id); gotReply(b, Date.now()); save(); draw(); toast(`${b.company} moved to In conversation.`); },
  failed: e => { const { b, m } = findMail(e.dataset.id); m.status = 'failed'; m.error = 'You marked this as bounced.'; b.check = 'bad'; save(); draw(); },
  refresh: () => { toast('Checking Gmail.'); readReplies(); }, gmail: () => connectGmail().then(() => toast('Gmail is connected.'), e => toast(e.message)),
  buyer: e => buyerBox(buyer(e.dataset.id)), view: () => { ui.view = ui.view === 'board' ? 'table' : 'board'; draw(); },
  del: e => { const b = buyer(e.dataset.id); confirmBox(`Remove ${esc(b.company)}?`, 'The buyer and its emails are deleted from this browser.', 'Remove', () => { S.buyers = S.buyers.filter(x => x !== b); save(); draw(); }); },
  csv: () => download('buyers.csv', '\uFEFF' + [['Company', 'Type', 'Country', 'City', 'Website', 'Email', 'Phone', 'Stage', 'Notes'], ...S.buyers.map(b => [b.company, b.type, b.country, b.city, b.website, b.email, b.phone, stageName(b.stage), b.notes])].map(r => r.map(x => `"${String(x ?? '').replace(/^([=+\-@])/, "'$1").replaceAll('"', '""')}"`).join(',')).join('\r\n'), 'text/csv'),
  backup: () => { const { reoon, trackerKey, hunter, ...cfg } = S.cfg; download(`buyer-desk-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ ...S, cfg }), 'application/json'); }, restore: () => $('#bfile').click(),
  wipe: () => confirmBox('Delete everything?', 'All buyers, emails and settings in this browser are removed. This cannot be undone.', 'Delete everything', () => { S = blank(); ui.batch = []; save(); draw(); })
};
Object.assign(A, MA);
const F = {
  find: async (f, sub) => { const d = new FormData(f), c = COUNTRIES.find(x => x.toLowerCase() === d.get('country').trim().toLowerCase()); if (!c) return toast('Choose a country from the list.'); const types = d.getAll('types'); if (!types.length) return toast('Choose at least one kind of buyer.'); Object.assign(S.me, { product: d.get('product').trim(), email: d.get('email').trim() }); S.last = { country: c, types, count: +d.get('count') }; save(); ui.find = 'auto'; if (sub?.value !== 'map' && !ready()) await ping(); if (sub?.value !== 'map' && !ready()) return engine.on ? dialog('<h2>Sign in to Claude first</h2><p class="soft">Your browser opens a sign-in page. Come back here when it is done.</p><div><button class="btn main" data-do="login">Sign in</button></div>') : how(); location.hash = 'find'; sub?.value === 'map' ? mapSearch() : findBuyers(); },
  paste: f => useRows('Pasted list', parseCSV(new FormData(f).get('t'))), map: () => { }, me: f => { Object.assign(S.me, Object.fromEntries(new FormData(f))); save(); toast('Saved.'); }, me2: f => { F.me(f); $('#dlg').close(); companyBox.next?.(); },
  gmail: f => { const v = new FormData(f).get('gmailId').trim(); if (v && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) return toast('That does not look like a Google client ID.'); S.cfg.gmailId = v; save(); draw(); toast('Saved.'); },
  tracker: async f => { const d = new FormData(f), t = d.get('tracker').trim(); if (t && !/^https:\/\//.test(t)) return toast('The tracker address must start with https://'); S.cfg.tracker = t; S.cfg.trackerKey = d.get('trackerKey').trim(); save(); draw(); if (t) toast(await readSeen().catch(() => false) ? 'Tracking works.' : 'Saved, but the tracker did not answer. Check the address and key.'); },
  finder: f => { const d = new FormData(f); S.cfg.finder = d.get('finder'); S.cfg.hunter = d.get('hunter').trim(); save(); draw(); toast('Saved.'); },
  later: f => { const t = new Date(new FormData(f).get('day') + 'T00:00').getTime(), l = picked(); if (!(t > Date.now())) return toast('Choose a day after today.'); l.forEach(({ m }) => { if (m.step) m.dueAt = t; else m.later = t; }); ui.pick.clear(); save(); $('#dlg').close(); draw(); toast(`${many(l.length, 'email')} saved for ${when(t)}.`); },
  reoon: f => { S.cfg.reoon = new FormData(f).get('reoon').trim(); save(); draw(); toast('Saved.'); },
  pace: f => { const d = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, +v])); if (d.f2 <= d.f1) return toast('The second follow-up must come after the first.'); Object.assign(S.cfg, d); save(); toast('Saved.'); },
  bedit: f => { const b = buyer(f.dataset.id), d = new FormData(f), e = d.get('email').trim().toLowerCase(); if (e !== b.email) Object.assign(b, { email: e, check: '', confirmed: false, emailSource: '' }); b.notes = d.get('notes'); b.noContact = d.has('noContact'); save(); $('#dlg').close(); draw(); checkEmails([b]); }
};
Object.assign(F, MF);
document.addEventListener('click', e => { const t = e.target.closest('[data-do]'); if (t) { e.preventDefault(); A[t.dataset.do]?.(t); } });
document.addEventListener('submit', e => { e.preventDefault(); F[e.target.dataset.form]?.(e.target, e.submitter); });
document.addEventListener('input', e => { const t = e.target; if (t.closest('form')) dirty = true; if (t.dataset.edit) { findMail(t.dataset.id).m[t.dataset.edit] = t.value; save(); } mInput(t); if (t.id === 'q') { ui.q = t.value; const at = t.selectionStart; draw(); $('#q').focus(); $('#q').setSelectionRange(at, at); } });
document.addEventListener('change', e => {
  const t = e.target; mChange(t);
  if (t.dataset.pick) { if (t.checked && ['ready', 'due'].includes(ui.box) && picked().length >= room()) { t.checked = false; return toast(room() ? `Only ${many(room(), 'email')} can still go out today. Save the rest for later.` : 'Today\'s limit is reached. Save these for later.'); } t.checked ? ui.pick.add(t.dataset.pick) : ui.pick.delete(t.dataset.pick); draw(); }
  if (t.id === 'file') readFile(t.files[0]);
  if (t.id === 'lcountry') { ui.list.country = t.value.trim(); draw(); }
  if (t.closest('[data-form=map]')) { ui.list.map[t.name] = +t.value; draw(); $(`[data-form=map] [name=${t.name}]`).focus(); }
  if (t.dataset.stageOf) { const b = buyer(t.dataset.stageOf); b.stage = t.value; save(); draw(); }
  if (t.id === 'bfile' && t.files[0]) t.files[0].text().then(x => { const d = JSON.parse(x); if (!Array.isArray(d.buyers) || !d.buyers.every(b => b.id && Array.isArray(b.mails))) throw 0; confirmBox('Replace what is here?', `The backup has ${many(d.buyers.length, 'buyer')}. It replaces everything in this browser.`, 'Restore', () => { S = { ...blank(), ...d, cfg: { ...S.cfg, ...d.cfg } }; save(); draw(); }); }).catch(() => toast('This is not a Buyer Desk backup.'));
});
let drag = null;
document.addEventListener('dragstart', e => { drag = e.target.closest?.('.tile')?.dataset.id; });
document.addEventListener('dragover', e => { const z = e.target.closest?.('.col,#drop'); $$('.over').forEach(x => x !== z && x.classList.remove('over')); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('drop', e => { const z = e.target.closest?.('.col,#drop'); if (!z) return; e.preventDefault(); z.classList.remove('over'); if (z.id === 'drop') return readFile(e.dataTransfer.files[0]); if (drag) { buyer(drag).stage = z.dataset.stage; save(); draw(); } });
addEventListener('hashchange', () => { draw(); scrollTo(0, 0); $('#main').focus(); });
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { S = { ...blank(), ...JSON.parse(e.newValue) }; draw(); } });
addEventListener('beforeunload', e => { if (sending || job) e.preventDefault(); });
draw(); ping(); setInterval(ping, 20000); setInterval(readReplies, 300000);
