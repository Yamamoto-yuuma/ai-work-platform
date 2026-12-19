// /api/ai: relays the app's AI requests to Claude. Only signed-in members (with an access doc) may call it,
// and each person gets a daily limit so a leaked login can't run up the bill.
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import Anthropic from '@anthropic-ai/sdk';

initializeApp();
const KEY = defineSecret('ANTHROPIC_API_KEY');
const MODEL = defineString('AI_MODEL', { default: 'claude-opus-5-5' });
const DAILY = defineString('AI_DAILY_LIMIT', { default: '150' });
const SYSTEM = 'あなたは二人暮らしのカップルが使う家計・予定・家事のアプリの中のアシスタントです。どちらか一方の味方はしません。指示された形式だけで答えてください。';

const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // Japan date
const fail = (res, status, code, message) => res.status(status).json({ code, message });

function parseJson(text) {
  const t = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
  try { return JSON.parse(t); } catch {}
  const a = t.search(/[[{]/);
  const b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return undefined;
}

export const ai = onRequest(
  { region: 'asia-northeast1', secrets: [KEY], timeoutSeconds: 120, memory: '512MiB', maxInstances: 3 },
  async (req, res) => {
    if (req.method !== 'POST') return fail(res, 405, 'method', 'POST only');
    const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
    if (!m) return fail(res, 401, 'not_granted', 'ログインが必要です');
    let uid;
    try { uid = (await getAuth().verifyIdToken(m[1])).uid; } catch { return fail(res, 401, 'not_granted', 'ログインし直してください'); }
    const db = getFirestore();
    if (!(await db.doc(`access/${uid}`).get()).exists) return fail(res, 403, 'not_granted', '招待されていません');

    const { prompt, json, images } = req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 60000) return fail(res, 400, 'bad_request', '内容がありません');
    const imgs = Array.isArray(images) ? images.slice(0, 4).filter(i =>
      i && /^image\/(jpeg|png|gif|webp)$/.test(i.media_type) && typeof i.data === 'string' && i.data.length < 7_000_000) : [];

    // per-person daily cap
    const use = db.doc(`aiUse/${uid}_${today()}`);
    const n = await db.runTransaction(async t => {
      const c = ((await t.get(use)).data()?.n || 0) + 1;
      t.set(use, { n: c, at: FieldValue.serverTimestamp() }, { merge: true });
      return c;
    });
    if (n > (+DAILY.value() || 150)) return fail(res, 429, 'rate_limited', '今日はAIをたくさん使いました。明日また使えます');

    const client = new Anthropic({ apiKey: KEY.value() });
    try {
      const r = await client.beta.messages.create({
        model: MODEL.value() || 'claude-opus-5-5',
        max_tokens: 8000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        system: SYSTEM,
        messages: [{
          role: 'user',
          content: [
            ...imgs.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.media_type, data: i.data } })),
            { type: 'text', text: prompt },
          ],
        }],
      });
      if (r.stop_reason === 'refusal') return fail(res, 422, 'refused', 'この内容には答えられませんでした');
      const text = r.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
      if (!json) return res.json({ text });
      const data = parseJson(text);
      if (data === undefined) return fail(res, 502, 'bad_json', '読み取れませんでした');
      return res.json({ data });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return fail(res, 429, 'rate_limited', '混み合っています');
      if (e instanceof Anthropic.AuthenticationError) { console.error('Anthropic key rejected'); return fail(res, 500, 'failed', 'AIの設定に問題があります'); }
      if (e instanceof Anthropic.APIError) { console.error('Anthropic error', e.status, e.message); return fail(res, 502, 'failed', 'AIが応答しませんでした'); }
      console.error(e);
      return fail(res, 500, 'failed', 'うまくいきませんでした');
    }
  });
