// Moves the app from the current owner's account to the account that signed in most recently
// without access (the owner signs in with the new account just before running this).
// Usage: node transfer-owner.mjs [--apply]   (without --apply it only reports what it would do)
// Logs never print emails or data, because this repo's Actions logs are public.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const APPLY = process.argv.includes('--apply');
initializeApp();
const auth = getAuth(), db = getFirestore();
const SHARED = ['members', 'tx', 'tasks', 'cal', 'fixed', 'settle', 'save', 'ideas', 'config', 'invites'];
const die = m => { console.error('STOP: ' + m); process.exit(1); };

const owner = (await db.doc('meta/owner').get()).data()?.uid;
if (!owner) die('no owner yet');
const accessIds = new Set((await db.collection('access').get()).docs.map(d => d.id));

const users = [];
let page;
do { page = await auth.listUsers(1000, page?.pageToken); users.push(...page.users); } while (page.pageToken);
const fresh = users.filter(u => !accessIds.has(u.uid) && !u.disabled)
  .sort((a, b) => Date.parse(b.metadata.lastSignInTime || 0) - Date.parse(a.metadata.lastSignInTime || 0));
if (!fresh.length) die('no signed-in account without access. Sign in with the new account first.');
const to = fresh[0], from = owner;
if (to.uid === from) die('the newest account is already the owner');

const swap = v => v === from ? to.uid : Array.isArray(v) ? v.map(swap)
  : v && typeof v === 'object' && v.constructor === Object ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k === from ? to.uid : k, swap(x)])) : v;

console.log(`accounts: ${users.length}, without access: ${fresh.length}`);
console.log(`new owner = the account that signed in last, at ${to.metadata.lastSignInTime}`);
let changed = 0, moved = 0;
const ops = [];
for (const c of SHARED) for (const d of (await db.collection(c).get()).docs) {
  const data = d.data(), next = swap(data);
  if (c === 'members' && d.id === from) { ops.push(b => { b.set(db.doc(`members/${to.uid}`), next); b.delete(d.ref); }); moved++; continue; }
  if (JSON.stringify(next) !== JSON.stringify(data)) { ops.push(b => b.set(d.ref, next)); changed++; }
}
const priv = (await db.collection(`data/users/${from}`).get()).docs;
for (const d of priv) ops.push(b => { b.set(db.doc(`data/users/${to.uid}/${d.id}`), swap(d.data())); b.delete(d.ref); });
console.log(`member doc moved: ${moved}, shared docs updated: ${changed}, private docs moved: ${priv.length}`);

if (!APPLY) { console.log('dry run only. Run again with apply to do it.'); process.exit(0); }

// keep a copy of everything touched, readable only with admin access
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const bk = db.collection(`_backup/${stamp}/docs`);
let bb = db.batch(), n = 0;
for (const c of SHARED) for (const d of (await db.collection(c).get()).docs) { bb.set(bk.doc(`${c}__${d.id}`), d.data()); if (++n % 400 === 0) { await bb.commit(); bb = db.batch(); } }
for (const d of priv) { bb.set(bk.doc(`priv__${d.id}`), d.data()); if (++n % 400 === 0) { await bb.commit(); bb = db.batch(); } }
await bb.commit();

let b = db.batch(), k = 0;
const flush = async () => { await b.commit(); b = db.batch(); k = 0; };
for (const op of ops) { op(b); if (++k >= 150) await flush(); }
b.set(db.doc(`access/${to.uid}`), { owner: true, at: Date.now(), from: 'transfer' });
b.set(db.doc('meta/owner'), { uid: to.uid, at: Date.now(), prev: from });
b.delete(db.doc(`access/${from}`));
await flush();
await auth.updateUser(from, { disabled: true }); // turned off, not deleted, so it can be undone
console.log(`done. backup: _backup/${stamp}. old account disabled.`);
