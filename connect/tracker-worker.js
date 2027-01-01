// Buyer Desk "seen" tracker for Cloudflare Workers (free plan).
// Needs a KV binding named SEEN and a secret named KEY. See connect/README.md.
const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0));
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const m = u.pathname.match(/^\/p\/([a-f0-9]{32})\.gif$/);
    if (m) {
      if (!(await env.SEEN.get(m[1]))) await env.SEEN.put(m[1], new Date().toISOString(), { expirationTtl: 15552000 });
      return new Response(GIF, { headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store' } });
    }
    if (u.pathname === '/seen' && req.method === 'POST') {
      if (!env.KEY || req.headers.get('Authorization') !== 'Bearer ' + env.KEY) return new Response('no', { status: 401, headers: cors });
      const ids = (await req.json()).ids.filter(i => /^[a-f0-9]{32}$/.test(i)).slice(0, 40);
      const out = {};
      await Promise.all(ids.map(async i => { const t = await env.SEEN.get(i); if (t) out[i] = t; }));
      return Response.json(out, { headers: cors });
    }
    return new Response('Buyer Desk tracker is on.', { headers: cors });
  }
};
