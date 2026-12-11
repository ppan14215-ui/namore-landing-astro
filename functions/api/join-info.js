// GET /api/join-info?code=ABC123
//
// What the partner join page (/join/CODE) shows above the fold: who invited
// you and how many names they already love. Returns ONLY
//   { ok, a, b, likes }
//   a     inviter's first name (or null)
//   b     the first name the inviter typed for their partner (or null)
//   likes number of names the inviter marked "love" (a count, never names)
//
// Privacy rules, on purpose:
//   - Never which names. Double-blind voting is the product.
//   - Only for invites nobody has joined yet. Once partner B is in, the
//     answer is { ok:false } and the page stays generic.
//   - First word of each name only, letters only, max 20 chars.
//   - The service-role key stays in this function. Nothing else leaves.
// Any failure answers { ok:false, why } with status 200: the page then keeps
// its generic text, so this endpoint can never break a join. `why` is a fixed
// word for our own measurement (no_key, bad_code, http_401, not_found,
// joined, error); it carries no data about the invite.

const FALLBACK_URL = 'https://uonadiozmdtrrgicsvyu.supabase.co';
// Placeholders the app stores when no real name was typed (inviteMessage.ts).
const NOT_A_NAME = ['you', 'du', 'tú', 'tu', 'toi', 'partner', 'your partner', 'dein partner', 'me', 'ich'];

function json(body) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, max-age=60',
      'x-robots-tag': 'noindex',
    },
  });
}

export function firstName(raw) {
  if (typeof raw !== 'string') return null;
  const whole = raw.trim().toLowerCase();
  if (!whole || NOT_A_NAME.includes(whole)) return null;
  const word = raw.trim().split(/\s+/)[0].replace(/[^\p{L}\p{M}'’-]/gu, '');
  if (word.length < 2 || word.length > 20) return null;
  if (NOT_A_NAME.includes(word.toLowerCase())) return null;
  return word;
}

export async function onRequestGet({ request, env }) {
  const code = (new URL(request.url).searchParams.get('code') || '').toUpperCase();
  if (!/^[A-Z0-9]{4,10}$/.test(code)) return json({ ok: false, why: 'bad_code' });

  const base = env.SUPABASE_URL || FALLBACK_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return json({ ok: false, why: 'no_key' });
  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  try {
    const sRes = await fetch(
      `${base}/rest/v1/sessions?code=eq.${code}` +
        '&select=id,partner_a_id,partner_b_id,partner_a_name,partner_b_name&limit=1',
      { headers },
    );
    if (!sRes.ok) return json({ ok: false, why: 'http_' + sRes.status });
    const s = (await sRes.json())[0];
    if (!s || !s.partner_a_id) return json({ ok: false, why: 'not_found' });
    if (s.partner_b_id) return json({ ok: false, why: 'joined' });

    let likes = 0;
    const vRes = await fetch(
      `${base}/rest/v1/votes?session_id=eq.${s.id}&user_id=eq.${s.partner_a_id}&vote=eq.love&select=name`,
      { method: 'HEAD', headers: { ...headers, Prefer: 'count=exact', Range: '0-0' } },
    );
    const m = (vRes.headers.get('content-range') || '').match(/\/(\d+)$/);
    if (m) likes = Math.min(parseInt(m[1], 10), 9999);

    return json({ ok: true, a: firstName(s.partner_a_name), b: firstName(s.partner_b_name), likes });
  } catch (e) {
    return json({ ok: false, why: 'error' });
  }
}
