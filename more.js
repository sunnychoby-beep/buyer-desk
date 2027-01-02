// Inbound (profile, posts, accounts, product page, enquiries), replies, quotations and orders.
import { S, ui, job, $, $$, esc, save, toast, many, when, buyer, draw, dialog, confirmBox, download, head, empty, jobBox, runJob, ready, ping, how, addBuyer, companyBox, inp, canMail, DAY } from './app.js?v=4';
import { uid, safeUrl, validEmail, COUNTRIES } from './lib.js?v=4';

const ymd = t => { const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const at = s => s ? new Date(s + 'T00:00').getTime() : 0;
const day = s => s ? when(at(s)) : '';
const data = f => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
const sel = (n, l, list, v, c = '') => `<label class="${c}">${l}<select name="${n}">${list.map(x => Array.isArray(x) ? x : [x, x]).map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const go = h => { if (location.hash === '#' + h) draw(); else location.hash = h; };
async function copy(t, done = 'Copied.') { try { await navigator.clipboard.writeText(t); toast(done); return true; } catch { toast('Your browser did not allow copying. Select the text and copy it.'); return false; } }
async function needClaude() { if (!ready()) await ping(); if (ready()) return true; how(); return false; }
function needCompany(next) { if (S.me.name && S.me.company && S.me.product) return true; companyBox(next); return false; }

// ---------- Claims that can hurt the exporter's name ----------
const CERTS = /\b(ISO ?\d*|CE|FDA|BIS|HACCP|GMP|FSSAI|APEDA|Halal|Kosher|GOTS|OEKO-?TEX|REACH|RoHS|SGS|SGCC|BIFMA|Organic certified)\b/g;
export function risks(text) {
  const t = String(text || ''), out = [], facts = (S.me.facts || '').toLowerCase();
  const say = t.match(/\b(guarante\w*|100 ?%|no\.? ?1|number one|world'?s best|best quality|cheapest|lowest price|risk[- ]free|largest exporter|leading exporter)/gi);
  if (say) out.push(`Says "${[...new Set(say.map(x => x.toLowerCase()))].join('", "')}". Keep it only if you can prove it.`);
  const cert = [...new Set(t.match(CERTS) || [])].filter(c => !facts.includes(c.toLowerCase())); if (cert.length) out.push(`Mentions ${cert.join(', ')}, which is not in your company facts.`);
  if (/!{2,}/.test(t) || /\b[A-Z]{5,}\b.*\b[A-Z]{5,}\b/.test(t)) out.push('Looks like shouting: capital letters or many exclamation marks.');
  if (/\[[^\]]{2,40}\]|\bXX+\b/.test(t)) out.push('Has a blank that still needs filling in.');
  return out;
}
const riskBox = t => { const r = risks(t); return r.length ? `<div class="note warn"><b>Check before this goes out</b>${r.map(x => `<br>${esc(x)}`).join('')}</div>` : ''; };

// ---------- Counts ----------
export const waiting = () => S.buyers.filter(b => b.replyAt && !b.answeredAt && !['won', 'lost'].includes(b.stage)).sort((a, b) => b.replyAt - a.replyAt);
export const newEnquiries = () => S.enquiries.filter(e => e.status === 'new');
export const postsDue = () => S.posts.filter(p => p.status === 'approved' && p.day <= ymd(Date.now()));
const DOCS = ['Proforma invoice', 'Commercial invoice', 'Packing list', 'Certificate of origin', 'Shipping bill', 'Bill of lading or airway bill', 'Insurance'];
const STEPS = [['sample', 'Sample sent'], ['price', 'Price agreed'], ['making', 'In production'], ['shipped', 'Shipped'], ['done', 'Paid and closed']];
function reminders() {
  const now = ymd(Date.now()), soon = ymd(Date.now() + 5 * DAY), out = [];
  for (const o of S.orders || []) {
    if (o.step === 'done') continue;
    if (o.step === 'sample' && o.sampleOn && at(o.sampleOn) < Date.now() - 7 * DAY) out.push([o, `Ask ${o.company} about the sample`, `Sent ${day(o.sampleOn)}`]);
    if (o.advanceOn && !o.advancePaid && o.advanceOn <= now) out.push([o, `Advance from ${o.company} is due`, `Expected ${day(o.advanceOn)}`]);
    if (o.balanceOn && !o.balancePaid && o.balanceOn <= now) out.push([o, `Balance from ${o.company} is due`, `Expected ${day(o.balanceOn)}`]);
    const left = DOCS.filter(d => !o.docs?.includes(d)).length;
    if (o.shipOn && o.shipOn <= soon && o.step !== 'shipped' && left) out.push([o, `${many(left, 'document')} open for ${o.company}`, `Ships ${day(o.shipOn)}`]);
  }
  return out;
}
export function inboundTodo() {
  const d = S.posts.filter(p => p.status === 'draft').length, p = postsDue().length, r = reminders();
  return [...r.slice(0, 3).map(([, h, t]) => [esc(h), esc(t), 'goOrders', 'Open']),
    p && [`Publish ${many(p, 'post')}`, 'Approved and planned for today or earlier', 'goPostsReady', 'Open'],
    d && [`Read ${many(d, 'post')}`, 'Written and waiting for your approval', 'goPosts', 'Read'],
    !S.profile.about && ['Write your company profile', 'Buyers look you up before they answer', 'goProfile', 'Start']].filter(Boolean);
}
export function inboundCard() {
  const week = Date.now() - 7 * DAY, n = s => S.posts.filter(p => p.status === s).length;
  const k = [[newEnquiries().length, 'New enquiries', 'enquiries'], [S.enquiries.filter(e => e.buyerId).length, 'Became buyers', 'enquiries'], [n('approved'), 'Posts planned', 'posts'], [n('posted'), 'Posts published', 'posts']];
  return `<section class="card"><div><h2><a href="#inbound">Inbound</a></h2><p class="soft">${S.enquiries.length ? `${many(S.enquiries.length, 'enquiry', 'enquiries')} came to you` : 'No enquiries yet'}</p></div><div class="key two">${k.map(([x, t, h]) => `<a href="#${h}"><b>${x}</b><span>${t}</span></a>`).join('')}</div><p class="week">Last 7 days: ${many(S.enquiries.filter(e => e.at > week).length, 'enquiry', 'enquiries')}, ${many(S.posts.filter(p => p.postedAt > week).length, 'post')} published</p></section>`;
}
const options = list => `<div class="opts">${list.map(([h, t, p, n]) => `<a href="#${h}"><h2>${t}</h2><p>${p}</p><span>${n}</span></a>`).join('')}</div>`;
export function outboundHome() {
  const s = S.buyers.flatMap(b => b.mails).filter(m => m.sentAt).length, o = (S.orders || []).filter(x => x.step !== 'done').length;
  return head('Outbound', 'You go to the buyer: find the company, write to it, and follow it to an order.') + options([
    ['find', 'Find buyers', 'Search by product and country, or upload a Volza or Dollar Business list.', many(S.buyers.length, 'buyer')],
    ['emails', 'Emails', 'Read, approve and tick who gets an email today. Follow-ups are written too.', `${s} sent`],
    ['replies', 'Replies', 'See who wrote back and get an answer drafted for you.', `${waiting().length} waiting`],
    ['buyers', 'Buyers', 'Every company by stage, with notes and a check for fake buyers.', `${S.buyers.filter(b => ['talking', 'sample'].includes(b.stage)).length} talking to you`],
    ['quotes', 'Quotations', 'Fill in products and prices, then print or save a PDF.', many(S.quotes.length, 'quotation')],
    ['orders', 'Samples and orders', 'Samples, documents, advance and balance, with reminders.', `${o} open`]]);
}
export function inboundHome() {
  const on = Object.values(S.channels).filter(c => c.url).length;
  return head('Inbound', 'The buyer comes to you: they see your profile, posts and products, then send an enquiry.') + options([
    ['profile', 'Company profile', 'One true story about your company for LinkedIn, Instagram and your website.', S.profile.about ? 'Written' : 'Not written yet'],
    ['posts', 'Posts', 'Plan a week of posts. Nothing is published until you approve it.', `${S.posts.filter(p => p.status === 'approved').length} planned`],
    ['channels', 'Social accounts', 'LinkedIn, Instagram, Facebook and YouTube in one place.', `${on} of ${CH.length} links added`],
    ['products', 'Product page', 'A catalogue page with photos and an enquiry button.', many(S.products.length, 'product')],
    ['enquiries', 'Enquiries', 'Everyone who wrote to you, from any channel, in one list.', `${newEnquiries().length} new`]]);
}

// ---------- Company profile ----------
const PARTS = [['headline', 'LinkedIn headline', 220, 2], ['about', 'LinkedIn about', 2600, 9], ['bio', 'Instagram bio', 150, 3], ['website', 'Website introduction', 900, 5], ['pitch', 'When someone asks what you do', 400, 3]];
function pProfile() {
  const p = S.profile;
  return head('Company profile', 'Written only from facts you give, so a buyer who checks finds nothing false.', `<button class="btn ${p.about ? '' : 'main'}" data-do="writeProfile" ${job ? 'disabled' : ''}>${p.about ? 'Write it again' : 'Write my profile'}</button>`) + `<div class="stack">${jobBox()}
  <section class="card stack"><div><h2>Facts it uses</h2><p class="soft">${S.me.facts ? esc(S.me.facts) : 'No facts added yet. Add sizes, minimum order, certificates you hold and countries you supply.'}</p></div><div><button class="btn" data-do="facts">Edit facts</button></div></section>
  ${p.about ? PARTS.map(([k, t, max, rows]) => `<section class="card stack" style="gap:12px"><div class="row between"><h2>${t}</h2><button class="btn sm" data-do="copyPart" data-k="${k}">Copy</button></div><textarea rows="${rows}" data-part="${k}" aria-label="${t}">${esc(p[k])}</textarea><p class="small ${(p[k] || '').length > max ? 'bad' : 'soft'}">${(p[k] || '').length} of ${max} characters</p>${riskBox(p[k])}</section>`).join('') : ''}</div>`;
}

// ---------- Social accounts ----------
const CH = [
  ['linkedin', 'LinkedIn profile', 'Your own profile. Buyers check the person before the company.', 'https://www.linkedin.com/feed/?shareActive=true', 'A LinkedIn app for Buyer Desk. Then you sign in to LinkedIn and press Allow.'],
  ['linkedinpage', 'LinkedIn company page', 'The page buyers open to see if your company is real.', 'https://www.linkedin.com/company/', 'LinkedIn has to approve Buyer Desk first, and you must be an admin of the page.'],
  ['instagram', 'Instagram', 'Product photos, packing and factory life.', 'https://www.instagram.com/', 'Meta has to review Buyer Desk and verify the business first. Your account must be a professional account.'],
  ['facebook', 'Facebook page', 'Useful where buyers and importers use Facebook for business.', 'https://www.facebook.com/', 'Meta has to review Buyer Desk first, and you must manage the page.'],
  ['youtube', 'YouTube', 'Factory, packing and product videos.', 'https://studio.youtube.com/', 'Google has to audit Buyer Desk first. Until then uploads stay private.']];
const chName = k => CH.find(c => c[0] === k)?.[1] || k;
function pChannels() {
  return head('Social accounts', 'You sign in on the platform itself, so Buyer Desk never sees your password.') + `<section class="card">${CH.map(([k, n, p]) => `<form class="conn" data-form="channel" data-k="${k}"><h3>${n}</h3><span class="pill off">Not connected</span><p class="full">${p}</p><label class="full">Link to your account<input name="url" type="url" placeholder="https://" value="${esc(S.channels[k]?.url)}"></label><div class="full row"><button class="btn">Save link</button><button type="button" class="btn main" data-do="connect" data-k="${k}">Connect</button></div></form>`).join('')}</section>
  <p class="note" style="margin-top:20px">Until an account is connected, press <b>Copy and open</b> on a post: the text is copied and the platform opens for you to paste it.</p>`;
}

// ---------- Posts ----------
const POSTCH = ['linkedin', 'linkedinpage', 'instagram', 'facebook'];
function pPosts() {
  const k = ui.posts, tabs = [['draft', 'To read'], ['approved', 'Planned'], ['posted', 'Published']], list = S.posts.filter(p => p.status === k).sort((a, b) => k === 'posted' ? b.postedAt - a.postedAt : a.day < b.day ? -1 : 1);
  return head('Posts', 'Nothing is published until you approve it.', '<div class="row"><button class="btn" data-do="ownPost">Write one myself</button></div>') + `<div class="stack">${jobBox()}
  <form class="card form" data-form="posts"><label class="w6">What should the posts be about?<input name="topic" required maxlength="300" placeholder="Packing for export, our new size, a trade fair we are attending" value="${esc(ui.topic)}"></label>
  <fieldset class="w6" style="border:0;padding:0;margin:0"><legend class="lab" style="margin-bottom:9px">Where?</legend><div class="types">${POSTCH.map((c, i) => `<label><input type="checkbox" name="ch" value="${c}" ${i === 0 || S.channels[c]?.url ? 'checked' : ''}>${chName(c)}</label>`).join('')}</div></fieldset>
  ${sel('count', 'How many posts?', ['3', '5', '7'], '3', 'w3')}<label class="w3">First one on<input name="day" type="date" min="${ymd(Date.now())}" value="${ymd(Date.now() + DAY)}" required></label>
  <div class="w6"><button class="btn main big" ${job ? 'disabled' : ''}>Write posts</button></div></form>
  <div><div class="tabs" role="tablist">${tabs.map(([t, n]) => `<button role="tab" aria-selected="${t === k}" data-do="postTab" data-k="${t}">${n} <span class="n">${S.posts.filter(p => p.status === t).length}</span></button>`).join('')}</div>
  ${list.length ? `<div class="posts">${list.slice(0, 100).map(postCard).join('')}</div>` : empty(...{ draft: ['No posts to read', 'Say what to post about, and drafts appear here.'], approved: ['Nothing planned', 'Approve a post and it moves here on its day.'], posted: ['Nothing published yet', 'Posts move here after you publish them.'] }[k])}</div></div>`;
}
function postCard(p) {
  const done = p.status === 'posted';
  return `<article class="card stack" style="gap:12px"><div class="row between"><h3>${chName(p.channel)}</h3>${done ? `<span class="soft small">Published ${when(p.postedAt)}</span>` : `<input type="date" aria-label="Day" data-post="day" data-id="${p.id}" value="${p.day}" style="width:auto">`}</div>
  ${done ? `<p style="white-space:pre-wrap">${esc(p.text)}</p>` : `<textarea rows="8" data-post="text" data-id="${p.id}" aria-label="Post text">${esc(p.text)}</textarea>`}${p.photo ? `<p class="small soft"><b>Photo to take:</b> ${esc(p.photo)}</p>` : ''}${done ? '' : riskBox(p.text)}
  <div class="row">${p.status === 'draft' ? `<button class="btn main" data-do="postOk" data-id="${p.id}">Approve</button>` : ''}${p.status === 'approved' ? `<button class="btn main" data-do="postOpen" data-id="${p.id}">Copy and open</button><button class="btn" data-do="postDone" data-id="${p.id}">I published it</button>` : ''}<button class="txt bad" data-do="postDel" data-id="${p.id}">Delete</button></div></article>`;
}

// ---------- Product page ----------
function pProducts() {
  return head('Product page', 'A page buyers can open from your email, posts or website.', S.products.length ? '<div class="row"><button class="btn" data-do="pagePreview">Preview</button><button class="btn main" data-do="pageDownload">Download page</button></div>' : '') + `<div class="stack">
  ${S.products.length ? `<div class="opts">${S.products.map(p => `<article class="prod">${p.photo ? `<img src="${p.photo}" alt="${esc(p.name)}">` : ''}<h2>${esc(p.name)}</h2><p>${esc(p.text)}</p><span>${esc([p.moq && 'Minimum order ' + p.moq, p.hs && 'HS ' + p.hs].filter(Boolean).join(', '))}</span><button class="txt bad" data-do="prodDel" data-id="${p.id}">Remove</button></article>`).join('')}</div><p class="note">Put the downloaded page on your website. Its enquiry button opens an email to ${esc(S.me.email || 'the address in Settings')}. Add what arrives under Enquiries.</p>` : ''}
  <form class="card form" data-form="product"><h2 class="w6">Add a product</h2>${inp('name', 'Product name', '', 'required maxlength="120"')}${inp('moq', 'Minimum order', '', 'maxlength="80"')}<label class="w6">Description<textarea name="text" rows="3" required maxlength="700" placeholder="Sizes, grades, packing. Only what is true."></textarea></label>${inp('hs', 'HS code', '', 'maxlength="12"')}<label class="w3">Photo<input name="photo" type="file" accept="image/*"></label><div class="w6"><button class="btn ${S.products.length ? '' : 'main'}">Add product</button></div></form></div>`;
}
async function shrink(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 720 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = bmp.width * k; c.height = bmp.height * k; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .78);
}
function pageHtml() {
  const m = S.me, mail = p => `mailto:${encodeURIComponent(m.email || '')}?subject=${encodeURIComponent('Enquiry: ' + p)}&body=${encodeURIComponent('Company:\nCountry:\nQuantity needed:\nMessage:')}`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.company || 'Products')}</title><style>body{margin:0;font:17px/1.55 system-ui,sans-serif;color:#241b3a;background:#fff}main{max-width:1060px;margin:auto;padding:56px 22px}h1{font-size:clamp(30px,5vw,46px);line-height:1.12;margin:0 0 14px}header p{max-width:60ch;color:#5d5570;margin:0 0 44px;white-space:pre-line}section{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:34px 26px}img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px}h2{font-size:21px;margin:12px 0 4px}article p{margin:0 0 8px;color:#5d5570}a{color:#5c3aa8;font-weight:600}footer{margin-top:60px;padding-top:20px;border-top:1px solid #e3deee;color:#5d5570;white-space:pre-line}</style><main><header><h1>${esc(m.company || 'Our products')}</h1><p>${esc(S.profile.website || (m.product ? m.product + ' from India.' : ''))}</p></header><section>${S.products.map(p => `<article>${p.photo ? `<img src="${p.photo}" alt="${esc(p.name)}">` : ''}<h2>${esc(p.name)}</h2><p>${esc(p.text)}</p><p>${esc([p.moq && 'Minimum order: ' + p.moq, p.hs && 'HS code: ' + p.hs].filter(Boolean).join('. '))}</p>${m.email ? `<a href="${esc(mail(p.name))}">Ask for a price</a>` : ''}</article>`).join('')}</section><footer>${esc([m.company, m.address, m.email, m.website].filter(Boolean).join('\n'))}</footer></main></html>`;
}

// ---------- Enquiries ----------
const FROM = ['LinkedIn', 'Instagram', 'Facebook', 'YouTube', 'Website', 'WhatsApp', 'IndiaMART', 'Alibaba', 'Trade fair', 'Referral', 'Other'];
function pEnquiries() {
  const l = S.enquiries;
  return head('Enquiries', 'Add each one the day it arrives, whoever in your team receives it.', l.length ? '<button class="btn main" data-do="enqNew">Add an enquiry</button>' : '') + (l.length ? `<div class="scroll"><table><thead><tr><th>Who</th><th>Came from</th><th>What they want</th><th></th></tr></thead><tbody>${l.slice(0, 300).map(e => `<tr><td><b>${esc(e.company || e.name)}</b><span class="small">${esc([e.company && e.name, e.country, when(e.at)].filter(Boolean).join(', '))}</span></td><td>${esc(e.from)}</td><td style="max-width:380px">${esc(e.text)}${e.who ? `<span class="small">With ${esc(e.who)}</span>` : ''}</td><td>${e.buyerId && buyer(e.buyerId) ? `<button class="btn sm" data-do="enqReply" data-id="${e.id}">Open reply</button>` : e.status === 'closed' ? '<span class="pill off">Not a fit</span>' : `<div class="row"><button class="btn sm main" data-do="enqBuyer" data-id="${e.id}">Answer</button><button class="btn sm" data-do="enqClose" data-id="${e.id}">Not a fit</button></div>`}</td></tr>`).join('')}</tbody></table></div>` : `<section class="card stack"><h2>Add your first enquiry</h2>${enqForm()}</section>`);
}
const enqForm = () => `<form class="form" data-form="enquiry">${inp('company', 'Company', '', 'required maxlength="120"')}${inp('name', 'Person', '', 'maxlength="100"')}<label class="w3">Country<input name="country" list="c3" autocomplete="off"></label><datalist id="c3">${COUNTRIES.map(c => `<option value="${c}">`).join('')}</datalist>${sel('from', 'Came from', FROM, 'LinkedIn', 'w3')}${inp('email', 'Email', '', 'type="email"')}${inp('phone', 'Phone with country code', '', 'placeholder="+971"')}<label class="w6">Their message<textarea name="text" rows="4" required></textarea></label>${inp('who', 'Who in your team handles it?', '')}<div class="w6"><button class="btn main">Save enquiry</button></div></form>`;

// ---------- Replies ----------
function pReplies() {
  const list = S.buyers.filter(b => b.replyAt).sort((a, b) => !!a.answeredAt - !!b.answeredAt || b.replyAt - a.replyAt), b = list.find(x => x.id === ui.reply) || list[0];
  if (!b) return head('Replies') + empty('No replies yet', 'When a buyer answers your email, or you answer an enquiry, it appears here.', '<a class="btn" href="#emails">Open emails</a>');
  const a = b.answer || {};
  return head('Replies', 'Answer the same day if you can. You read every answer before it goes.') + (job ? `<div style="margin-bottom:20px">${jobBox()}</div>` : '') + `<div class="mail"><div class="mlist">${list.slice(0, 300).map(x => `<div class="mrow"><button data-do="replyOpen" data-id="${x.id}" ${x === b ? 'aria-current="true"' : ''}><b>${esc(x.company)}</b><span>${x.answeredAt ? 'Answered ' + when(x.answeredAt) : 'Waiting since ' + when(x.replyAt)}</span></button></div>`).join('')}</div>
  <div class="read"><div class="row between"><div><button class="txt" data-do="buyer" data-id="${b.id}" style="font-size:17px">${esc(b.company)}</button><p class="soft small">${esc([b.contact, b.country, b.email].filter(Boolean).join(' · '))}</p></div>${a.kind ? `<span class="pill">${esc(a.kind)}</span>` : ''}</div>
  <label>What they wrote<small>Gmail gives only the first lines. Paste the full message for a better answer.</small><textarea rows="5" style="min-height:110px" data-reply="replyText" data-id="${b.id}">${esc(b.replyText)}</textarea></label>
  ${a.ask ? `<p class="note"><b>You need to decide:</b> ${esc(a.ask)}</p>` : ''}
  ${a.draft != null ? `<label>Your answer<textarea data-reply="draft" data-id="${b.id}">${esc(a.draft)}</textarea></label>${riskBox(a.draft)}` : ''}
  <div class="row">${a.draft != null ? `<button class="btn main" data-do="replySend" data-id="${b.id}" ${validEmail(b.email) ? '' : 'disabled'}>Open in Gmail</button><button class="btn" data-do="replyCopy" data-id="${b.id}">Copy</button>` : ''}<button class="btn ${a.draft != null ? '' : 'main'}" data-do="replyWrite" data-id="${b.id}" ${job ? 'disabled' : ''}>${a.draft != null ? 'Write again' : 'Write an answer'}</button><button class="btn" data-do="quoteFor" data-id="${b.id}">Make a quotation</button>${b.answeredAt ? '' : `<button class="btn" data-do="answered" data-id="${b.id}">Mark as answered</button>`}</div></div></div>`;
}

// ---------- Quotations ----------
const TERMS = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'DAP', 'DDP'], CUR = ['USD', 'EUR', 'GBP', 'AED', 'INR'];
const sum = q => q.rows.reduce((t, r) => t + Math.round((+r.qty || 0) * (+r.price || 0) * 100), 0) / 100;
const money = (n, c) => `${c} ${n.toLocaleString(c === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function newQuote(b) { const y = new Date().getFullYear(), n = Math.max(0, ...S.quotes.filter(q => q.no.startsWith(`Q-${y}-`)).map(q => +q.no.split('-')[2])) + 1; return { id: uid(), no: `Q-${y}-${String(n).padStart(3, '0')}`, buyerId: b?.id || '', company: b?.company || '', country: b?.country || '', cur: 'USD', term: 'FOB', port: '', pay: '', until: ymd(Date.now() + 30 * DAY), notes: '', at: Date.now(), rows: [{ name: S.me.product || '', qty: '', unit: 'pcs', price: '' }] }; }
function pQuotes() {
  const q = ui.quote;
  if (!q) return head('Quotations', 'You set every price. Buyer Desk only does the sums and the layout.', S.quotes.length ? '<button class="btn main" data-do="quoteNew">New quotation</button>' : '') + (S.quotes.length ? `<div class="scroll"><table><thead><tr><th>Number</th><th>Buyer</th><th>Total</th><th>Valid until</th><th></th></tr></thead><tbody>${S.quotes.map(q => `<tr><td><button class="name" data-do="quoteEdit" data-id="${q.id}">${esc(q.no)}</button></td><td>${esc(q.company)}<span class="small">${esc(q.country)}</span></td><td>${money(sum(q), q.cur)}<span class="small">${esc([q.term, q.port].filter(Boolean).join(' '))}</span></td><td>${day(q.until)}${q.until < ymd(Date.now()) ? '<span class="small bad">Expired</span>' : ''}</td><td><button class="btn sm" data-do="quotePrint" data-id="${q.id}">Print or PDF</button></td></tr>`).join('')}</tbody></table></div>` : empty('No quotations yet', 'Make one in a minute and save it as a PDF.', '<button class="btn main" data-do="quoteNew">New quotation</button>'));
  return head(esc(q.no)) + `<form class="stack" data-form="quote"><section class="card form"><label class="w3">Buyer<input name="company" list="bl" required value="${esc(q.company)}" autocomplete="off"></label><datalist id="bl">${S.buyers.slice(0, 500).map(b => `<option value="${esc(b.company)}">`).join('')}</datalist>${inp('country', 'Country', q.country)}${sel('cur', 'Currency', CUR, q.cur)}${sel('term', 'Price basis', TERMS, q.term)}<label>Port or place<input name="port" value="${esc(q.port)}" placeholder="Nhava Sheva"></label><label class="w3">Payment terms<input name="pay" value="${esc(q.pay)}" placeholder="30% advance, balance against documents"></label><label class="w3">Valid until<input name="until" type="date" value="${q.until}" required></label></section>
  <section class="card stack"><h2>Products</h2><div class="qrows">${q.rows.map((r, i) => `<div class="qrow"><label>Product<input name="name${i}" value="${esc(r.name)}" required></label><label>Quantity<input name="qty${i}" type="number" min="0" step="any" value="${esc(r.qty)}" required></label><label>Unit<input name="unit${i}" value="${esc(r.unit)}"></label><label>Price each<input name="price${i}" type="number" min="0" step="any" value="${esc(r.price)}" required></label>${q.rows.length > 1 ? `<button type="button" class="txt bad" data-do="rowDel" data-i="${i}" aria-label="Remove row ${i + 1}">Remove</button>` : ''}</div>`).join('')}</div><div class="row between"><button type="button" class="btn" data-do="rowAdd">Add a product</button><b id="qsum" style="font-size:19px">Total ${money(sum(q), q.cur)}</b></div><label>Notes<textarea name="notes" rows="3" placeholder="Packing, delivery time, what is not included">${esc(q.notes)}</textarea></label></section>
  <div class="row"><button class="btn main">Save</button><button class="btn" name="then" value="print">Save and print</button><button type="button" class="btn" data-do="quoteBack">Back</button>${S.quotes.some(x => x.id === q.id) ? `<button type="button" class="txt bad" data-do="quoteDel" data-id="${q.id}">Delete</button>` : ''}</div></form>`;
}
function readQuote() {
  const f = $('[data-form=quote]'), q = ui.quote; if (!f || !q) return; const d = data(f);
  for (const k of ['company', 'country', 'cur', 'term', 'port', 'pay', 'until', 'notes']) q[k] = d[k];
  q.rows = q.rows.map((_, i) => ({ name: d['name' + i], qty: d['qty' + i], unit: d['unit' + i], price: d['price' + i] }));
}
function printQuote(q) {
  const m = S.me;
  $('#sheet').innerHTML = `<div class="qhead"><div><h1>${esc(m.company || 'Your company')}</h1><p>${esc([m.address, m.email, m.website].filter(Boolean).join('\n'))}</p></div><div><h2>Quotation</h2><p>${esc(q.no)}\n${when(q.at)} ${new Date(q.at).getFullYear()}</p></div></div><p><b>For</b><br>${esc(q.company)}<br>${esc(q.country)}</p><table><thead><tr><th>Product</th><th>Quantity</th><th>Price each</th><th>Amount</th></tr></thead><tbody>${q.rows.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.qty)} ${esc(r.unit)}</td><td>${money(+r.price || 0, q.cur)}</td><td>${money(Math.round((+r.qty || 0) * (+r.price || 0) * 100) / 100, q.cur)}</td></tr>`).join('')}<tr><td colspan="3"><b>Total ${esc([q.term, q.port].filter(Boolean).join(' '))}</b></td><td><b>${money(sum(q), q.cur)}</b></td></tr></tbody></table>${q.pay ? `<p><b>Payment</b><br>${esc(q.pay)}</p>` : ''}<p><b>Valid until</b><br>${day(q.until)} ${q.until.slice(0, 4)}</p>${q.notes ? `<p><b>Notes</b><br>${esc(q.notes)}</p>` : ''}${m.name ? `<p style="margin-top:40px">${esc(m.name)}<br>${esc(m.company)}</p>` : ''}`;
  const t = document.title; document.title = `${q.no} ${q.company}`; window.print(); document.title = t;
}

// ---------- Samples and orders ----------
function pOrders() {
  const l = S.orders || [], r = reminders();
  return head('Samples and orders', 'One place for what you sent, what is owed and which papers are open.', l.length ? '<button class="btn main" data-do="orderNew">Add an order</button>' : '') + `<div class="stack">${r.length ? `<section class="card"><h2>Needs attention</h2><div class="todo" style="margin-top:6px">${r.map(([o, h, p]) => `<div><span><h3>${esc(h)}</h3><p>${esc(p)}${o.who ? `, with ${esc(o.who)}` : ''}</p></span><button class="btn" data-do="orderEdit" data-id="${o.id}">Open</button></div>`).join('')}</div></section>` : ''}
  ${l.length ? `<div class="scroll"><table><thead><tr><th>Buyer</th><th>Stage</th><th>Value</th><th>Documents</th><th>Money</th><th>Ships</th></tr></thead><tbody>${l.map(o => `<tr><td><button class="name" data-do="orderEdit" data-id="${o.id}">${esc(o.company)}</button><span class="small">${esc(o.what)}</span></td><td><span class="pill">${STEPS.find(s => s[0] === o.step)[1]}</span></td><td>${o.value ? money(+o.value, o.cur) : '<span class="soft">Not set</span>'}</td><td>${o.docs?.length || 0} of ${DOCS.length} ready</td><td>${o.balancePaid ? 'Fully paid' : o.advancePaid ? 'Advance received' : 'Nothing received'}</td><td>${day(o.shipOn) || '<span class="soft">Not set</span>'}</td></tr>`).join('')}</tbody></table></div>` : empty('No samples or orders yet', 'Add one when a buyer asks for a sample or agrees a price.', '<button class="btn main" data-do="orderNew">Add an order</button>')}</div>`;
}
function orderBox(o = {}) {
  const c = (n, l, v) => `<label class="chk"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}>${l}</label>`, d = (n, l) => `<label class="w3">${l}<input type="date" name="${n}" value="${o[n] || ''}"></label>`;
  dialog(`<form class="stack" data-form="order" data-id="${o.id || ''}"><h2>${o.id ? esc(o.company) : 'Add an order'}</h2><div class="form"><label class="w3">Buyer<input name="company" list="bl2" required autocomplete="off" value="${esc(o.company)}"></label><datalist id="bl2">${S.buyers.slice(0, 500).map(b => `<option value="${esc(b.company)}">`).join('')}</datalist>${sel('step', 'Stage', STEPS, o.step || 'sample', 'w3')}<label class="w6">What is it?<input name="what" value="${esc(o.what)}" placeholder="2 sample panels, 8 mm"></label>${sel('cur', 'Currency', CUR, o.cur || 'USD', 'w3')}${inp('value', 'Order value', o.value, 'type="number" min="0" step="any"')}${d('sampleOn', 'Sample sent on')}${inp('track', 'Courier and tracking number', o.track)}${d('advanceOn', 'Advance expected on')}${d('balanceOn', 'Balance expected on')}<div class="w6 row">${c('advancePaid', 'Advance is in the bank', o.advancePaid)}${c('balancePaid', 'Balance is in the bank', o.balancePaid)}</div>${d('shipOn', 'Ships on')}${inp('who', 'Who handles it?', o.who)}</div>
  <fieldset style="border:0;padding:0;margin:0"><legend class="lab">Documents ready<small>Ask your customs broker what this shipment needs.</small></legend><div class="checks">${DOCS.map(x => `<label class="chk"><input type="checkbox" name="docs" value="${x}" ${o.docs?.includes(x) ? 'checked' : ''}>${x}</label>`).join('')}</div></fieldset><label>Notes<textarea name="notes" rows="3">${esc(o.notes)}</textarea></label>
  <div class="row"><button class="btn main">Save</button><button type="button" class="btn" data-do="close">Cancel</button>${o.id ? `<button type="button" class="txt bad" data-do="orderDel" data-id="${o.id}">Delete</button>` : ''}</div></form>`);
}

// ---------- Is this buyer real? ----------
const CHECKS = ['Website opens and shows this business', 'Email uses the same domain as the website', 'Found in the country\'s company register', 'Spoke to them by phone or video', 'Another supplier confirmed them', 'Payment terms protect you before shipping'];
export function checkList(b) {
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }, w = host(b.website), e = (b.email || '').split('@')[1] || '', n = b.checks?.length || 0;
  const hint = w && e ? e === w || w.endsWith('.' + e) || e.endsWith('.' + w) ? `The email and website share ${e}.` : `The email is at ${e} but the website is ${w}. Ask why.` : '';
  return `<details class="hist"><summary>Is this buyer real? ${n} of ${CHECKS.length} checked</summary>${hint ? `<p class="small soft" style="margin-top:10px">${esc(hint)}</p>` : ''}<div class="checks">${CHECKS.map((c, i) => `<label class="chk"><input type="checkbox" data-check="${i}" data-id="${b.id}" ${b.checks?.includes(i) ? 'checked' : ''}>${c}</label>`).join('')}</div></details>`;
}

export const MP = { profile: pProfile, posts: pPosts, channels: pChannels, products: pProducts, enquiries: pEnquiries, replies: pReplies, quotes: pQuotes, orders: pOrders };
const post = e => S.posts.find(p => p.id === e.dataset.id), enq = e => S.enquiries.find(x => x.id === e.dataset.id);
const answerText = b => `${b.answer.draft.trim()}\n\n${['Regards,', S.me.name, S.me.company, S.me.website].filter(Boolean).join('\n')}`;
async function writeProfile() {
  if (!needCompany(writeProfile) || !await needClaude()) return;
  const run = async () => { const r = await runJob('Writing your company profile', 'profile', { me: S.me }); if (r) { for (const [k] of PARTS) S.profile[k] = r[k] || ''; save(); draw(); } };
  S.profile.about ? confirmBox('Write the profile again?', 'This replaces the text you have now, including your own changes.', 'Write again', run) : run();
}
async function replyWrite(b) {
  if (!(b.replyText || '').trim()) return toast('Paste what the buyer wrote first.');
  if (!needCompany(() => replyWrite(b)) || !await needClaude()) return;
  const sent = b.mails.filter(m => m.sentAt).at(-1);
  const r = await runJob(`Writing an answer to ${b.company}`, 'reply', { me: S.me, buyer: b, message: b.replyText, sent: sent?.body || '' }); if (r) { b.answer = r; save(); draw(); }
}
export const MA = {
  goPosts: () => { ui.posts = 'draft'; go('posts'); }, goPostsReady: () => { ui.posts = 'approved'; go('posts'); }, goProfile: () => go('profile'), goOrders: () => go('orders'),
  writeProfile, facts: () => companyBox(draw), copyPart: e => copy(S.profile[e.dataset.k] || ''),
  connect: e => { const c = CH.find(x => x[0] === e.dataset.k); dialog(`<h2>Connect ${c[1]}</h2><p>Automatic posting is not switched on in this version yet.</p><p class="soft"><b>What it needs:</b> ${c[4]}</p><p class="soft">Until then, approve a post and press Copy and open.</p><div class="row"><a class="btn main" href="${esc(safeUrl(S.channels[c[0]]?.url) || c[3])}" target="_blank" rel="noopener noreferrer">Open ${c[1]}</a><button class="btn" data-do="close">Close</button></div>`); },
  postTab: e => { ui.posts = e.dataset.k; draw(); }, postOk: e => { post(e).status = 'approved'; save(); draw(); toast('Approved and planned.'); },
  ownPost: () => { S.posts.unshift({ id: uid(), channel: 'linkedin', text: '', photo: '', day: ymd(Date.now() + DAY), status: 'draft' }); ui.posts = 'draft'; save(); draw(); $('[data-post=text]')?.focus(); },
  postOpen: e => { const p = post(e), c = CH.find(x => x[0] === p.channel); copy(p.text, 'Text copied. Paste it in the window that opened.'); window.open(p.channel === 'linkedin' ? c[3] : safeUrl(S.channels[p.channel]?.url) || c[3], '_blank', 'noopener'); },
  postDone: e => { Object.assign(post(e), { status: 'posted', postedAt: Date.now() }); save(); draw(); }, postDel: e => { const p = post(e); confirmBox('Delete this post?', 'It is removed from Buyer Desk only.', 'Delete', () => { S.posts = S.posts.filter(x => x !== p); save(); draw(); }); },
  pagePreview: () => { const u = URL.createObjectURL(new Blob([pageHtml()], { type: 'text/html' })); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60000); }, pageDownload: () => download('products.html', pageHtml(), 'text/html'),
  prodDel: e => { const p = S.products.find(x => x.id === e.dataset.id); confirmBox(`Remove ${esc(p.name)}?`, 'It disappears from the next page you download.', 'Remove', () => { S.products = S.products.filter(x => x !== p); save(); draw(); }); },
  enqNew: () => dialog(`<h2>Add an enquiry</h2>${enqForm()}`), enqClose: e => { enq(e).status = 'closed'; save(); draw(); },
  enqBuyer: e => { const q = enq(e); let b = addBuyer({ company: q.company, country: q.country, email: q.email, phone: q.phone, contact: q.name }, 'Enquiry: ' + q.from) || S.buyers.find(x => x.company.toLowerCase() === q.company.toLowerCase() || q.email && x.email === q.email.toLowerCase()); if (!b) return toast('This company could not be added.'); Object.assign(b, { replyAt: q.at, replyText: q.text, answeredAt: 0, answer: null }); if (['new', 'contacted', 'lost'].includes(b.stage)) b.stage = 'talking'; q.buyerId = b.id; q.status = 'buyer'; ui.reply = b.id; save(); go('replies'); },
  enqReply: e => { ui.reply = enq(e).buyerId; go('replies'); }, replyOpen: e => { ui.reply = e.dataset.id; draw(); }, replyWrite: e => replyWrite(buyer(e.dataset.id)), replyCopy: e => copy(answerText(buyer(e.dataset.id))),
  replySend: e => { const b = buyer(e.dataset.id), s = b.mails.find(m => m.sentAt)?.subject; window.open('https://mail.google.com/mail/?' + new URLSearchParams({ view: 'cm', fs: 1, to: b.email, su: s ? 'Re: ' + s : `Your enquiry to ${S.me.company}`, body: answerText(b) }), '_blank', 'noopener'); confirmBox(`Did you send the answer to ${esc(b.company)}?`, 'It opened in Gmail. Press Send there, then come back here.', 'Yes, I sent it', () => MA.answered(e)); },
  answered: e => { buyer(e.dataset.id).answeredAt = Date.now(); save(); draw(); },
  quoteNew: () => { ui.quote = newQuote(); go('quotes'); }, quoteFor: e => { ui.quote = newQuote(buyer(e.dataset.id)); go('quotes'); }, quoteEdit: e => { ui.quote = structuredClone(S.quotes.find(q => q.id === e.dataset.id)); draw(); }, quoteBack: () => { ui.quote = null; draw(); }, quotePrint: e => printQuote(S.quotes.find(q => q.id === e.dataset.id)),
  rowAdd: () => { readQuote(); ui.quote.rows.push({ name: '', qty: '', unit: 'pcs', price: '' }); draw(); }, rowDel: e => { readQuote(); ui.quote.rows.splice(+e.dataset.i, 1); draw(); }, quoteDel: e => confirmBox('Delete this quotation?', 'This cannot be undone.', 'Delete', () => { S.quotes = S.quotes.filter(q => q.id !== e.dataset.id); ui.quote = null; save(); draw(); }),
  orderNew: () => orderBox(), orderEdit: e => orderBox(S.orders.find(o => o.id === e.dataset.id)), orderDel: e => confirmBox('Delete this order?', 'This cannot be undone.', 'Delete', () => { S.orders = S.orders.filter(o => o.id !== e.dataset.id); save(); draw(); })
};
export const MF = {
  channel: f => { const u = data(f).url, k = f.dataset.k; if (u && !safeUrl(u)) return toast('That link does not work. It should start with https://'); S.channels[k] = { url: u }; save(); draw(); toast('Saved.'); },
  posts: async f => {
    const d = new FormData(f), ch = d.getAll('ch'), topic = d.get('topic').trim(), n = +d.get('count'), from = at(d.get('day')); if (!ch.length) return toast('Choose at least one place to post.');
    ui.topic = topic; if (!needCompany(draw) || !await needClaude()) return;
    const r = await runJob(`Writing ${n} posts`, 'posts', { me: S.me, topic, count: n, channels: ch.map(chName), products: S.products.map(({ name, text }) => ({ name, text })) });
    if (r) { const step = n > 5 ? 1 : 2; r.posts.slice(0, n).forEach((p, i) => S.posts.push({ id: uid(), channel: ch[i % ch.length], text: p.text, photo: p.photo, day: ymd(from + i * step * DAY + DAY / 2), status: 'draft' })); ui.posts = 'draft'; ui.topic = ''; save(); draw(); toast(`${many(r.posts.length, 'post')} ready to read.`); }
  },
  product: async f => { const d = data(f); let photo = ''; if (d.photo?.size) try { photo = await shrink(d.photo); } catch { return toast('This photo could not be read. Use a JPG or PNG.'); } S.products.push({ id: uid(), name: d.name, text: d.text, moq: d.moq, hs: d.hs, photo }); save(); draw(); toast('Product added.'); },
  enquiry: f => { const d = data(f); S.enquiries.unshift({ id: uid(), at: Date.now(), status: 'new', ...d }); save(); $('#dlg').open && $('#dlg').close(); draw(); toast('Enquiry saved.'); },
  quote: (f, sub) => { readQuote(); const q = ui.quote; q.buyerId = S.buyers.find(b => b.company === q.company)?.id || ''; const i = S.quotes.findIndex(x => x.id === q.id); i < 0 ? S.quotes.unshift(q) : S.quotes[i] = q; ui.quote = null; save(); draw(); toast('Quotation saved.'); if (sub?.value === 'print') printQuote(q); },
  order: f => { const d = data(f), old = S.orders?.find(o => o.id === f.dataset.id), fd = new FormData(f), o = { ...old, ...d, id: old?.id || uid(), docs: fd.getAll('docs'), advancePaid: fd.has('advancePaid'), balancePaid: fd.has('balancePaid') }; S.orders ||= []; old ? S.orders[S.orders.indexOf(old)] = o : S.orders.unshift(o); const b = S.buyers.find(x => x.company === o.company); if (b) { if (o.step === 'sample' && ['new', 'contacted', 'talking'].includes(b.stage)) b.stage = 'sample'; if (o.step !== 'sample') b.stage = 'won'; } save(); $('#dlg').close(); draw(); toast('Saved.'); }
};
export function mInput(t) {
  if (t.dataset.post) { S.posts.find(p => p.id === t.dataset.id)[t.dataset.post] = t.value; save(); }
  if (t.dataset.part) { S.profile[t.dataset.part] = t.value; save(); }
  if (t.dataset.reply) { const b = buyer(t.dataset.id); t.dataset.reply === 'draft' ? b.answer.draft = t.value : b.replyText = t.value; save(); }
  if (t.closest?.('[data-form=quote]')) { readQuote(); $('#qsum').textContent = `Total ${money(sum(ui.quote), ui.quote.cur)}`; }
}
export function mChange(t) {
  if (t.dataset.check != null) { const b = buyer(t.dataset.id), i = +t.dataset.check; b.checks = (b.checks || []).filter(x => x !== i); if (t.checked) b.checks.push(i); save(); t.closest('details').querySelector('summary').textContent = `Is this buyer real? ${b.checks.length} of ${CHECKS.length} checked`; }
  if (t.dataset.post === 'text' || t.dataset.part || t.dataset.reply === 'draft') draw();
}
