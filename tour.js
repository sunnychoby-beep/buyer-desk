// The guided tutorial: everything is blurred except the part being explained.
const SEEN = 'buyerdesk.tour', $ = s => document.querySelector(s);
const nav = k => `#nav a[href="#${k}"]`;
// page, what to light up (first match wins), title, what it is, why it is here, how to use it
const STEPS = [
  ['today', null, 'Welcome to Buyer Desk', 'Buyer Desk is one place for your export work: finding overseas buyers, writing to them, answering them, and keeping track of the order.', '', 'This tutorial shows you each part, one click at a time. It takes about four minutes, and you can skip it whenever you like.'],
  ['today', ['#sections'], 'Three main parts', 'Everything sits under three headings. Dashboard is the summary. Outbound is where you go to the buyer. Inbound is where the buyer comes to you.', 'Most exporters keep this in Excel, Gmail and WhatsApp, and something always gets missed.', 'Press a heading to open it. Its options appear on the left, or just below on a phone.'],
  ['today', ['.split .card'], 'Your numbers', 'This counts every email you sent: replied, seen, not seen, or failed. The card next to it does the same for people who came to you.', 'You can tell in a few seconds whether the work is moving or stuck.', 'Press any number to see the emails behind it. It starts at zero and fills up as you work.'],
  ['today', ['.todo'], 'Next for you', 'A short list of what needs you today: emails to read, replies to answer, follow-ups, payments that are due.', 'Buyers are often lost because nobody followed up, not because they said no.', 'Open this every morning and work from the top down.'],
  ['today', ['#link'], 'Is Claude on?', 'Claude is the AI that searches for buyers and writes your emails. This tells you if it is running.', 'Without it you can still read, send and track, but it cannot search or write.', 'If it says off, press Turn on and follow the steps shown.'],
  ['settings', ['[data-form=me]'], 'Tell it about your company', 'Your name, company, product, and the facts Claude may use about you.', 'Emails, posts and your profile are written only from these facts. If a fact is wrong here, it will be wrong everywhere.', 'Fill this in first. Add sizes, minimum order, and only the certificates you really hold. Then press Save.'],
  ['find', ['[data-form=find]', '#main .card', '.drop'], 'Find buyers', 'Give your product, a country and the kind of buyer you want. Claude searches the web and reads each company\'s own website.', 'You get companies that fit your product, and most come with a published email.', 'Start small: one product, one country, 5 buyers. It takes a few minutes, so keep the page open.'],
  ['find', ['#main .tabs'], 'Already have a list?', 'Upload a list takes an Excel or CSV file from Volza, The Dollar Business, a trade fair or your own sheet.', 'You do not lose the data you have already paid for.', 'Press Upload a list, choose the file, and check that each column is matched correctly.'],
  ['find', ['[name=how]'], 'Quick map search', 'A free, fast search of a public map.', 'It is useful when you want names quickly. Most are small shops, and few have an email.', 'If a buyer has no email, press Find email next to their name and Buyer Desk looks for it.'],
  ['emails', [nav('emails')], 'Emails: read and approve', 'After you press Write emails, each buyer gets their own email here, with two follow-ups behind it.', 'The same email sent to everyone looks like spam. And it is your name on it, so nothing moves without you.', 'Open one under To read, change what you like, then press Approve. A warning appears if it makes a claim your facts do not support.'],
  ['emails', [nav('emails')], 'Emails: tick who gets one', 'Approved emails wait under Ready to send, with a tick box beside each buyer.', 'Sending too many in one day can push your emails into spam, so there is a daily limit you can see.', 'Tick two out of six, for example, and press Send 2 now. For the rest, tick them and choose Send later. Until Gmail is connected, each email opens in Gmail and you press Send there.'],
  ['replies', [nav('replies')], 'Replies', 'Everyone who wrote back, with those still waiting at the top.', 'A quick, clear answer is what turns a reply into an order.', 'Paste what the buyer wrote and press Write an answer. You get a draft, and it tells you what you need to decide, such as the price.'],
  ['buyers', [nav('buyers')], 'Buyers', 'Every company, arranged by stage from Not contacted to Order won.', 'You always know where each one stands, and nobody has to ask you.', 'Drag a company to its next stage. Open one to add notes, and use Is this buyer real? before you ship or spend money.'],
  ['quotes', [nav('quotes')], 'Quotations', 'A quotation with your products, prices, payment terms and total.', 'A buyer who gets a clear quotation quickly takes you seriously.', 'Fill in quantity and price. Buyer Desk does the sum, and you print it or save it as a PDF.'],
  ['orders', [nav('orders')], 'Samples and orders', 'What you sent, what money is due, and which documents are ready.', 'A late document or a forgotten balance costs real money.', 'Add an order when you send a sample. Fill in the dates, and reminders appear on your Dashboard.'],
  ['inbound', ['.opts'], 'Inbound: let buyers find you', 'These five options build your name online and collect everyone who contacts you.', 'Before a buyer answers, they usually look you up. An empty profile loses them.', 'Go through them in this order, from Company profile to Enquiries.'],
  ['profile', [nav('profile')], 'Company profile', 'Text about your company for LinkedIn, Instagram and your website.', 'It says the same true thing everywhere, so your company looks reliable.', 'Press Write my profile, read it, then copy each part to where it belongs.'],
  ['posts', ['[data-form=posts]'], 'Posts', 'Say what you want to talk about, and a few posts are written for you to approve.', 'Regular, useful posts show that your business is active.', 'Approve a post, then press Copy and open on its day and paste it. Each post also tells you which photo to take.'],
  ['channels', ['.conn'], 'Social accounts', 'The place for your LinkedIn, Instagram, Facebook and YouTube accounts.', 'So your whole team opens the right account from one place.', 'Save the link to each account. Automatic posting is not switched on yet, so for now you paste posts yourself.'],
  ['products', [nav('products')], 'Product page', 'A simple catalogue page with photos and a button to ask for a price.', 'You can send one link instead of ten photos on WhatsApp.', 'Add your products, press Preview, then download the page and put it on your website.'],
  ['enquiries', [nav('enquiries')], 'Enquiries', 'One list for everyone who contacts you, whether from LinkedIn, WhatsApp, IndiaMART or a trade fair.', 'Enquiries get lost when each staff member keeps their own.', 'Add each one the day it arrives and note who handles it. Press Answer to move it into Replies.'],
  ['today', null, 'You are ready', 'Start with three things: fill in your company, find 5 buyers in one country, and read the emails written for them.', '', 'To see this again, press How to use at the top of any page.']
];
let at = -1, only = null, root = null, timer = 0, back = '', lastFocus = null;
export const tourOpen = () => at >= 0;
const para = (h, t) => t ? `<p><b>${h}</b>${t}</p>` : '';
const target = () => { for (const s of STEPS[at][1] || []) { const e = [...document.querySelectorAll(s)].find(e => e.getClientRects().length); if (e) return e; } return null; };
const go = h => new Promise(ok => { if ((location.hash.slice(1) || 'today') === h) return ok(); addEventListener('hashchange', () => setTimeout(ok, 30), { once: true }); location.hash = h; });

function open() {
  root = document.createElement('div'); root.id = 'tour';
  root.innerHTML = '<i></i><i></i><i></i><i></i><div class="ring"></div><section role="dialog" aria-modal="true" aria-labelledby="tourh" tabindex="-1"></section>';
  document.body.append(root); lastFocus = document.activeElement;
  for (const e of document.body.children) if (e !== root && !/^(SCRIPT|NOSCRIPT)$/.test(e.tagName)) e.inert = true;
  root.addEventListener('click', e => { const k = e.target.closest('[data-tour]')?.dataset.tour; if (k) ({ next: () => move(1), back: () => move(-1), skip: close, all: () => { only = null; at = 1; show(); }, page: () => { only = pageSteps(back); at = only[0]; show(); }, find: () => { back = 'find'; close(); } })[k](); });
  addEventListener('keydown', keys); addEventListener('resize', place); addEventListener('scroll', place, true); timer = setInterval(place, 400);
}
const pageSteps = k => { const l = STEPS.map((s, i) => i).filter(i => STEPS[i][1] && STEPS[i][0] === (k === 'outbound' ? 'find' : k)); return l.length ? l : [1]; };
export function startTour(again) { if (root || $('#dlg').open) return; back = location.hash.slice(1) || 'today'; only = null; at = 0; open(); show(again); }
function move(d) {
  if (only) { const i = only.indexOf(at) + d; if (i < 0) return; if (i >= only.length) return close(); at = only[i]; } else { if (at + d < 0) return; if (at + d >= STEPS.length) return close(); at += d; }
  show();
}
async function show(again) {
  const mine = at, [page, , title, what, why, how] = STEPS[at], first = at === 0, last = at === STEPS.length - 1;
  await go(page); if (!root || mine !== at) return;
  const box = root.querySelector('section'), n = only ? `${only.indexOf(at) + 1} of ${only.length}` : `${at} of ${STEPS.length - 2}`;
  box.innerHTML = `${first || last ? '' : `<div class="thead"><span>${n}</span><button class="txt" data-tour="skip">${only ? 'Close' : 'Skip tutorial'}</button></div>`}<h2 id="tourh">${title}</h2>${first || last ? `<p>${what}</p><p>${how}</p>` : para('What it is', what) + para('Why it is here', why) + para('How to use it', how)}
  <div class="row">${first ? `<button class="btn main" data-tour="all">Start the tutorial</button>${again && back !== 'today' ? '<button class="btn" data-tour="page">Explain this page only</button>' : ''}<button class="btn" data-tour="skip">${again ? 'Close' : 'Skip'}</button>` : last ? '<button class="btn main" data-tour="find">Find my first buyers</button><button class="btn" data-tour="skip">Close</button>' : `${(only ? only.indexOf(at) : at - 1) > 0 ? '<button class="btn" data-tour="back">Back</button>' : ''}<button class="btn main" data-tour="next">${only && only.at(-1) === at ? 'Done' : 'Next'}</button>`}</div>`;
  const e = target(), small = innerWidth < 760;
  document.body.style.paddingBottom = small ? '70vh' : ''; // room to lift the last items above the card
  if (e && !e.closest('.bar0')) { e.scrollIntoView({ block: 'nearest', inline: 'center' }); if (!e.closest('.side') || small) { const r = e.getBoundingClientRect(), h = $('.bar0').offsetHeight; scrollTo(0, scrollY + r.top - h - 18); } } else scrollTo(0, 0);
  place(); box.scrollTop = 0; (box.querySelector('.btn.main') || box).focus({ preventScroll: true });
}
function place() {
  if (!root || at < 0) return;
  const W = innerWidth, H = innerHeight, box = root.querySelector('section'), ring = root.querySelector('.ring'), sides = root.querySelectorAll('i'), e = target(), small = W < 760, gap = 14;
  const cut = (i, l, t, w, h) => { sides[i].style.cssText = `left:${l}px;top:${t}px;width:${Math.max(0, w)}px;height:${Math.max(0, h)}px`; };
  const bw = box.offsetWidth, bh = box.offsetHeight;
  if (!e) { cut(0, 0, 0, W, H); [1, 2, 3].forEach(i => cut(i, 0, 0, 0, 0)); ring.style.display = 'none'; box.style.left = `${(W - bw) / 2}px`; box.style.top = `${Math.max(12, (H - bh) / 2)}px`; return; }
  const r = e.getBoundingClientRect(), l = Math.max(4, Math.round(r.left) - 7), t = Math.max(4, Math.round(r.top) - 7), right = Math.min(W - 4, Math.round(r.right) + 7); let bottom = Math.min(H - 4, Math.round(r.bottom) + 7), x, y;
  if (small) { x = (W - bw) / 2; y = H - bh - 12; bottom = Math.round(Math.max(t + 40, Math.min(bottom, y - gap))); }
  else if (W - right > bw + gap * 2) { x = right + gap; y = t; }
  else if (l > bw + gap * 2) { x = l - bw - gap; y = t; }
  else if (H - bottom < bh + gap * 2 && t > bh + gap * 2) { y = t - bh - gap; x = l + (right - l - bw) / 2; }
  else { bottom = Math.round(Math.max(t + 60, Math.min(bottom, H - bh - gap * 2))); y = bottom + gap; x = l + (right - l - bw) / 2; }
  box.style.left = `${Math.max(12, Math.min(W - bw - 12, x))}px`; box.style.top = `${Math.max(12, Math.min(H - bh - 12, y))}px`;
  cut(0, 0, 0, W, t); cut(1, 0, bottom, W, H - bottom); cut(2, 0, t, l, bottom - t); cut(3, right, t, W - right, bottom - t);
  ring.style.cssText = `left:${l}px;top:${t}px;width:${right - l}px;height:${bottom - t}px`;
}
function keys(e) { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' && at > 0 && at < STEPS.length - 1) move(1); else if (e.key === 'ArrowLeft' && at > 1) move(-1); else return; e.preventDefault(); }
function close() {
  if (!root) return; try { localStorage.setItem(SEEN, '1'); } catch { /* shows again next time */ }
  clearInterval(timer); removeEventListener('keydown', keys); removeEventListener('resize', place); removeEventListener('scroll', place, true);
  document.body.style.paddingBottom = ''; root.remove(); root = null; at = -1; for (const e of document.body.children) e.inert = false;
  location.hash = back; scrollTo(0, 0); if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
}
export function firstTour() { let seen = '1'; try { seen = localStorage.getItem(SEEN); } catch { /* private mode: do not interrupt */ } if (!seen) startTour(); }
