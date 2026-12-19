// Builds the Firebase Hosting site from ../index.html (the same app as the claude.ai artifact).
// Usage: npm ci && node build.mjs    -> public/, firebase.json, .firebaserc
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'public');
const cfgPath = process.env.FUTARI_CONFIG || path.join(here, 'config.json');
if (!fs.existsSync(cfgPath)) { console.error('config.json is missing (copy config.example.json and fill in firebaseConfig)'); process.exit(1); }
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const web = cfg.firebaseConfig;
if (!web?.apiKey || !web?.projectId) { console.error('config.json: firebaseConfig.apiKey / projectId missing'); process.exit(1); }
// AI: 'gemini' (Firebase AI Logic, no server), 'claude' (Cloud Function /api/ai) or off
const mode = (process.env.AI_MODE ?? (cfg.ai === true ? 'claude' : cfg.ai || '')).toLowerCase();
const ai = ['gemini', 'claude'].includes(mode) ? mode : false;
const claude = ai === 'claude';

let html = fs.readFileSync(path.join(here, '..', 'index.html'), 'utf8');

// claude.ai-only bits
html = html.replace(/<script type="module">const h=self\.claude\?\.hot[\s\S]*?<\/script>\s*/, '');
html = html.replace(/<meta name="claude:search"[^>]*>\s*/, '');
const swaps = [
  ['claude.ai で開くと、二人でデータを共有して使えます。いまは保存できません。', 'つながっていません。通信を確かめて、開き直してください。'],
  ["toast('claude.aiで開くと保存できます')", "toast('ログインすると保存できます')"],
  ["toast('AIはclaude.aiで開くと使えます')", "toast('AIはまだ準備中です')"],
  ["'AIはこの画面ではまだ使えません。claude.aiでページを開いてください。'", "'AIはまだ準備中です。設定が終わると使えるようになります。'"],
];
for (const [a, b] of swaps) {
  if (!html.includes(a)) { console.error('build: text not found in index.html: ' + a); process.exit(1); }
  html = html.split(a).join(b);
}

const v = Date.now().toString(36);
const head = `
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="ふたり">
<script src="/vendor/firebase.js?v=${v}"></script>
<script>window.__FB=${JSON.stringify({ ...web, ai, geminiModel: cfg.geminiModel || 'gemini-3.6-flash', appCheckSiteKey: cfg.appCheckSiteKey || '', geminiKey: process.env.GEMINI_API_KEY || '' })}</script>
<script src="/shim.js?v=${v}"></script>
`;
if (!html.includes('</title>')) { console.error('build: no <title>'); process.exit(1); }
html = html.replace('</title>', '</title>' + head);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'vendor'), { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.copyFileSync(path.join(here, 'shim.js'), path.join(out, 'shim.js'));
const { build } = await import('esbuild');
await build({ entryPoints: [path.join(here, 'vendor-entry.mjs')], bundle: true, minify: true, format: 'iife',
  target: ['es2020', 'safari15'], outfile: path.join(out, 'vendor', 'firebase.js'), logLevel: 'warning', legalComments: 'none' });
for (const f of fs.readdirSync(path.join(here, 'static'))) fs.copyFileSync(path.join(here, 'static', f), path.join(out, f));

const hosting = {
  public: 'public',
  ignore: ['firebase.json', '**/.*'],
  headers: [
    { source: '/index.html', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    { source: '/', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    { source: '/vendor/**', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }] },
  ],
  rewrites: [
    ...(claude ? [{ source: '/api/ai', function: { functionId: 'ai', region: 'asia-northeast1' } }] : []),
    { source: '**', destination: '/index.html' },
  ],
};
const fb = { hosting, firestore: { rules: 'firestore.rules' } };
if (claude) fb.functions = [{ source: 'functions', codebase: 'default', runtime: 'nodejs22' }];
fs.writeFileSync(path.join(here, 'firebase.json'), JSON.stringify(fb, null, 2) + '\n');
fs.writeFileSync(path.join(here, '.firebaserc'), JSON.stringify({ projects: { default: web.projectId } }, null, 2) + '\n');
console.log(`built public/ for ${web.projectId} (AI: ${ai || 'off'})`);
