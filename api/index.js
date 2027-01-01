// One function serves every /api/* call. All permission checks happen here, never only in the page.
const { Pool } = require('pg');
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);
const prices = require('./_prices.js');

const COLLS = ['recipes', 'products', 'order', 'settings', 'counts', 'trash', 'orders', 'backups', 'backupdata'];
const DAY = 864e5, TRASH_DAYS = 90, BACKUP_DAYS = 30, SESSION_DAYS = 30;
const ROLES = ['owner', 'manager', 'cook'];
class Err extends Error { constructor(status, msg) { super(msg); this.status = status } }

let pool, ready;
function db() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Err(503, 'The database isn’t connected yet.');
  if (!pool) { pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 }); pool.on('error', e => console.error('pool', e.message)) }
  return pool;
}
async function init() {
  const c = await db().connect();
  try {
    await c.query('begin'); await c.query('select pg_advisory_xact_lock(7101)');
    await c.query(`
      create sequence if not exists doc_seq;
      create table if not exists docs(coll text not null, id text not null, data jsonb, seq bigint not null, deleted boolean not null default false, updated timestamptz not null default now(), primary key(coll,id));
      create index if not exists docs_seq on docs(seq);
      create table if not exists users(id text primary key, name text not null, login text not null unique, hash text not null, role text not null, active boolean not null default true, created timestamptz not null default now(), last_seen timestamptz);
      create table if not exists sessions(token text primary key, user_id text not null references users(id) on delete cascade, expires timestamptz not null);
      create table if not exists attempts(key text primary key, n int not null, until timestamptz not null);
      create table if not exists log(n bigserial primary key, at timestamptz not null default now(), who text not null, op text not null, path text not null, label text not null default '');${prices.SQL}`);
    await c.query('commit');
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
const q = async (t, v) => (await db().query(t, v)).rows;
async function tx(fn) {
  const c = await db().connect();
  try { await c.query('begin'); const r = await fn(async (t, v) => (await c.query(t, v)).rows); await c.query('commit'); return r }
  catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}

// ---- passwords and sessions
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const eq = (a, b) => { const x = Buffer.from(sha(String(a))), y = Buffer.from(sha(String(b))); return crypto.timingSafeEqual(x, y) };
async function hash(pw) { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + (await scrypt(pw, s, 64)).toString('hex') }
async function check(pw, h) { const [s, k] = h.split(':'), a = await scrypt(pw, s, 64), b = Buffer.from(k, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b) }
const DUMMY = '00000000000000000000000000000000:' + '00'.repeat(64);
const goodPw = p => { if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new Err(400, 'Use a password with at least 8 characters.'); return p };
const cleanLogin = l => { l = String(l || '').trim().toLowerCase(); if (!/^[a-z0-9._@+-]{2,80}$/.test(l)) throw new Err(400, 'Use letters and numbers for the username, with no spaces.'); return l };
const cleanName = n => { n = String(n || '').trim(); if (!n || n.length > 60) throw new Err(400, 'Enter a name.'); return n };
const isHttps = req => !!process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https';
const cookie = (req, v, age) => `inman=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${isHttps(req) ? '; Secure' : ''}`;
const tokenOf = req => (String(req.headers.cookie || '').match(/(?:^|;\s*)inman=([a-f0-9]{64})/) || [])[1];
async function signIn(req, res, u) {
  const t = crypto.randomBytes(32).toString('hex');
  await q('delete from sessions where expires<now()');
  await q('insert into sessions values($1,$2,now()+$3*interval \'1 day\')', [sha(t), u.id, SESSION_DAYS]);
  await q('update users set last_seen=now() where id=$1', [u.id]);
  res.setHeader('Set-Cookie', cookie(req, t, SESSION_DAYS * 86400));
  return { id: u.id, name: u.name, login: u.login, role: u.role };
}
async function whoami(req) {
  const t = tokenOf(req); if (!t) return null;
  const [u] = await q(`select u.id,u.name,u.login,u.role,u.last_seen,s.expires from sessions s join users u on u.id=s.user_id where s.token=$1 and s.expires>now() and u.active`, [sha(t)]);
  if (!u) return null;
  // stay signed in while the app is being used
  if (!u.last_seen || Date.now() - u.last_seen > 36e5) { await q('update users set last_seen=now() where id=$1', [u.id]); await q('update sessions set expires=now()+$2*interval \'1 day\' where token=$1', [sha(t), SESSION_DAYS]) }
  return { id: u.id, name: u.name, login: u.login, role: u.role };
}
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
async function guard(keys) { const r = await q('select 1 from attempts where key=any($1) and until>now() and n>=case when key like \'ip:%\' then 30 else 6 end', [keys]); if (r.length) throw new Err(429, 'Too many tries. Wait 15 minutes and try again.') }
const missed = keys => Promise.all(keys.map(k => q(`insert into attempts values($1,1,now()+interval '15 minutes') on conflict(key) do update set n=case when attempts.until<now() then 1 else attempts.n+1 end, until=now()+interval '15 minutes'`, [k])));

// ---- what each person may see
function seenBy(role, coll, d) {
  if (role !== 'cook' || !d) return d;
  if (coll === 'recipes') { const { price, fc, ...r } = d; return { ...r, ings: (d.ings || []).map(i => { if (!i.pr) return i; const { price, vendor, ...pr } = i.pr; return { ...i, pr } }) } }
  if (coll === 'products') { const { offers, onHand, par, cnt, cq, ...p } = d; return { ...p, offers: {} } }
  return null;
}
const readable = role => role === 'cook' ? ['recipes', 'products'] : COLLS.filter(c => c !== 'backupdata');

// ---- what each person may change
async function allowed(role, op, coll, id, data, old, sql, user) {
  if (role === 'owner') return;
  const no = m => { throw new Err(403, m || 'Your login can’t change that.') };
  if (role !== 'manager') no('Your login can look but not change anything.');
  if (['recipes', 'products', 'order', 'settings'].includes(coll)) return;
  if (coll === 'counts') {
    if (op === 'delete') no();
    if (old && !['open', 'canceled'].includes(old.status)) no('That inventory is closed. Only the owner can change it.');
    if (!['open', 'canceled', 'closed'].includes(data.status)) no('Only the owner can unlock an inventory.');
    return;
  }
  // a submitted order is a record: a manager can add one, and take back their own for ten minutes (Undo)
  if (coll === 'orders') {
    if (op === 'set' && !old) return;
    if (op === 'delete' && (!old || (old.by === user && Date.now() - old.at < 6e5))) return;
    no('Only the owner can change or delete a past order.');
  }
  if (coll === 'trash') {
    if (op !== 'delete') { if (old) no(); return }
    if (!old || old.at + TRASH_DAYS * DAY < Date.now()) return;
    // a deleted recipe may leave the trash only once it has been put back, or the delete was undone
    if (old.type === 'deleted' && (await sql('select 1 from docs where coll=\'recipes\' and id=$1 and not deleted', [String(old.rid)])).length) return;
    no('Only the owner can empty the trash.');
  }
  // the daily safety copy is made by whoever opens the app first that day
  if (coll === 'backups' || coll === 'backupdata') {
    if (op === 'set' && /^d-\d{4}-\d\d-\d\d(-\d+)?$/.test(id)) { if (coll === 'backups' && old) no(); if (coll === 'backupdata' && (await sql('select 1 from docs where coll=\'backups\' and id=$1 and not deleted', [id.slice(0, 12)])).length) no(); return }
    const day = (id.match(/^d-(\d{4}-\d\d-\d\d)/) || [])[1];
    if (op === 'delete' && day && Date.parse(day) < Date.now() - (BACKUP_DAYS - 1) * DAY) return;
    no('Only the owner can use restore points.');
  }
  no();
}
const obj = d => d && typeof d === 'object' && !Array.isArray(d);
async function apply(user, ops, quiet) {
  if (!Array.isArray(ops) || !ops.length || ops.length > 2000) throw new Err(400, 'Nothing to save.');
  return tx(async sql => {
    // one writer at a time, so numbers are handed out in the order changes land and no reader skips one
    await sql('select pg_advisory_xact_lock(7102)');
    const out = [], logs = [];
    for (const o of ops) {
      const m = String(o.path || '').match(/^([a-z]+)\/([A-Za-z0-9_.-]{1,120})$/);
      if (!m || !COLLS.includes(m[1]) || !['set', 'update', 'delete'].includes(o.op)) throw new Err(400, 'That change isn’t valid.');
      const [, coll, id] = m;
      if (o.op !== 'delete' && (!obj(o.data) || JSON.stringify(o.data).length > 9e5)) throw new Err(400, 'That change isn’t valid.');
      const [row] = await sql('select data from docs where coll=$1 and id=$2 and not deleted', [coll, id]), old = row?.data;
      if (o.op === 'update' && !old) throw new Err(404, 'That was deleted by someone else.');
      let data = o.op === 'delete' ? null : o.op === 'update' ? { ...old, ...o.data } : o.data;
      if (coll === 'products') data = prices.keepOld(old, data);
      await allowed(user.role, o.op, coll, id, data, old, sql, user.name);
      if (o.op === 'delete' && !old) continue;
      const [r] = await sql(`insert into docs values($1,$2,$3,nextval('doc_seq'),$4,now()) on conflict(coll,id) do update set data=excluded.data,seq=excluded.seq,deleted=excluded.deleted,updated=now() returning seq`, [coll, id, data && JSON.stringify(data), o.op === 'delete']);
      out.push({ c: coll, i: id, d: data, s: +r.seq });
      if (!quiet && !/^backup/.test(coll)) logs.push([user.name, o.op === 'delete' ? 'deleted' : old ? 'changed' : 'added', coll + '/' + id, String((data || old).name || (data || old).date || (data || old).recipe?.name || '').slice(0, 90)]);
    }
    for (const l of logs) await sql('insert into log(who,op,path,label) values($1,$2,$3,$4)', l);
    return out;
  });
}

// ---- calls
const need = (u, ...roles) => { if (!u) throw new Err(401, 'Sign in first.'); if (roles.length && !roles.includes(u.role)) throw new Err(403, 'Your login can’t do that.') };
const API = {
  'GET me': async (req, u) => { const [{ n }] = await q('select count(*)::int n from users'); return { user: u, setup: !n, code: !!process.env.SETUP_CODE } },
  async 'POST setup'(req, u, b, res) {
    const code = process.env.SETUP_CODE; if (!code || code.length < 8) throw new Err(503, 'Add a SETUP_CODE of at least 8 characters in the hosting settings first.');
    const k = ['ip:' + ipOf(req), 'setup']; await guard(k);
    if (!eq(b.code, code)) { await missed(k); throw new Err(403, 'That setup code isn’t right.') }
    const name = cleanName(b.name), login = cleanLogin(b.login), h = await hash(goodPw(b.password));
    const me = await tx(async sql => { await sql('select pg_advisory_xact_lock(7103)'); if ((await sql('select 1 from users limit 1')).length) throw new Err(409, 'The owner login already exists. Sign in instead.'); return (await sql('insert into users(id,name,login,hash,role) values($1,$2,$3,$4,\'owner\') returning *', [crypto.randomUUID(), name, login, h]))[0] });
    return { user: await signIn(req, res, me) };
  },
  async 'POST login'(req, u, b, res) {
    const login = String(b.login || '').trim().toLowerCase().slice(0, 80), k = ['ip:' + ipOf(req), 'u:' + login]; await guard(k);
    const [x] = await q('select * from users where login=$1', [login]), ok = await check(String(b.password || '').slice(0, 200), x?.hash || DUMMY);
    if (!x || !ok || !x.active) { await missed(k); throw new Err(401, x && ok ? 'This login has been turned off. Ask the owner.' : 'That username or password isn’t right.') }
    await q('delete from attempts where key=$1', ['u:' + login]);
    return { user: await signIn(req, res, x) };
  },
  async 'POST logout'(req, u, b, res) { const t = tokenOf(req); if (t) await q('delete from sessions where token=$1', [sha(t)]); res.setHeader('Set-Cookie', cookie(req, '', 0)); return {} },
  async 'POST password'(req, u, b) {
    need(u); const k = ['pw:' + u.id]; await guard(k); const [x] = await q('select hash from users where id=$1', [u.id]);
    if (!await check(String(b.old || ''), x.hash)) { await missed(k); throw new Err(403, 'Your current password isn’t right.') }
    await q('update users set hash=$2 where id=$1', [u.id, await hash(goodPw(b.password))]); await q('delete from sessions where user_id=$1 and token<>$2', [u.id, sha(tokenOf(req))]); return {};
  },
  async 'GET sync'(req, u, b, res, p) {
    need(u); const since = Math.max(0, +p.get('since') || 0);
    const rows = await q('select coll c,id i,data d,seq s,deleted x from docs where seq>$1 and coll=any($2) and ($1>0 or not deleted) order by seq', [since, readable(u.role)]);
    const [{ m }] = await q('select coalesce(max(seq),0) m from docs');
    return { role: u.role, seq: rows.length ? Math.max(+rows.at(-1).s, since) : Math.max(since, 0), top: +m, docs: rows.map(r => ({ c: r.c, i: r.i, d: r.x ? null : seenBy(u.role, r.c, r.d), s: +r.s })) };
  },
  async 'GET doc'(req, u, b, res, p) {
    need(u, 'owner', 'manager'); const [c, i] = String(p.get('path')).split('/'); if (!COLLS.includes(c) || (c === 'backupdata' && u.role !== 'owner')) throw new Err(403, 'Your login can’t open that.');
    const [r] = await q('select data d from docs where coll=$1 and id=$2 and not deleted', [c, i]); return { d: r?.d ?? null };
  },
  async 'POST write'(req, u, b) { need(u, 'owner', 'manager'); return { docs: await apply(u, b.ops) } },
  async 'POST import'(req, u, b) {
    need(u, 'owner'); if (!Array.isArray(b.docs) || !b.docs.every(d => Array.isArray(d) && d.length === 3 && !/^backup/.test(d[0]))) throw new Err(400, 'That isn’t an Inman Social backup file.');
    const r = await apply(u, b.docs.map(([c, i, data]) => ({ op: 'set', path: c + '/' + i, data })), true); await q('insert into log(who,op,path,label) values($1,\'loaded\',\'file\',$2)', [u.name, r.length + ' items from a file']); return { n: r.length };
  },
  async 'GET users'(req, u) { need(u, 'owner'); return { users: await q('select id,name,login,role,active,last_seen from users order by array_position(array[\'owner\',\'manager\',\'cook\'],role),name') } },
  async 'POST users'(req, u, b) {
    need(u, 'owner');
    if (b.do === 'add') { if (!ROLES.includes(b.role)) throw new Err(400, 'Pick a type.'); try { await q('insert into users(id,name,login,hash,role) values($1,$2,$3,$4,$5)', [crypto.randomUUID(), cleanName(b.name), cleanLogin(b.login), await hash(goodPw(b.password)), b.role]) } catch (e) { if (e.code === '23505') throw new Err(409, 'That username is taken.'); throw e } await q('insert into log(who,op,path,label) values($1,\'added\',\'login\',$2)', [u.name, b.name + ', ' + b.role]); return {} }
    return tx(async sql => {
      await sql('select pg_advisory_xact_lock(7103)'); const [x] = await sql('select * from users where id=$1', [String(b.id)]); if (!x) throw new Err(404, 'That login is gone.');
      const last = x.role === 'owner' && x.active && (await sql('select count(*)::int n from users where role=\'owner\' and active'))[0].n < 2, stop = () => { if (last) throw new Err(400, 'You need at least one owner login.') };
      const did = { off: 'turned off', on: 'turned on', role: 'changed', password: 'new password for', remove: 'deleted' }[b.do]; if (!did) throw new Err(400, 'Not a valid change.');
      if (b.do === 'off') { stop(); await sql('update users set active=false where id=$1', [x.id]); await sql('delete from sessions where user_id=$1', [x.id]) }
      if (b.do === 'on') await sql('update users set active=true where id=$1', [x.id]);
      if (b.do === 'role') { if (!ROLES.includes(b.role)) throw new Err(400, 'Pick a type.'); if (b.role !== 'owner') stop(); await sql('update users set role=$2 where id=$1', [x.id, b.role]); }
      if (b.do === 'password') { await sql('update users set hash=$2 where id=$1', [x.id, await hash(goodPw(b.password))]); if (x.id !== u.id) await sql('delete from sessions where user_id=$1', [x.id]) }
      if (b.do === 'remove') { stop(); await sql('delete from users where id=$1', [x.id]) }
      await sql('insert into log(who,op,path,label) values($1,$2,\'login\',$3)', [u.name, did, x.name]); return {};
    });
  },
  // open to anyone on purpose: the key only locks things, and the status is two counts
  'GET pricekey': async () => prices.show((await prices.key(q)).pub),
  async 'GET pricestatus'(req, u, b, res, p) { const [r] = await q('select applied,skipped,ok from pricebatch where id=$1', [String(p.get('id'))]); return r ? { done: true, ...r } : { done: false } },
  async 'GET log'(req, u) { need(u, 'owner'); await q('delete from log where at<now()-interval \'180 days\''); return { log: await q('select at,who,op,path,label from log order by n desc limit 200') } },
};

async function body(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  let s = '', n = 0; for await (const c of req) { n += c.length; if (n > 4.4e6) throw new Err(413, 'That file is too big.'); s += c } return s ? JSON.parse(s) : {};
}
module.exports = async (req, res) => {
  const send = (st, d) => { res.statusCode = st; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(d)) };
  try {
    const url = new URL(req.url, 'http://x'), name = url.searchParams.get('p') || url.pathname.replace(/^\/api\/?/, ''), key = req.method + ' ' + name;
    if (!Object.hasOwn(API, key)) throw new Err(404, 'Not found.');
    if (req.method === 'POST') {
      // only this site's own pages may send changes
      const o = req.headers.origin; if (!/^application\/json/.test(req.headers['content-type'] || '') || (o && new URL(o).host !== (req.headers['x-forwarded-host'] || req.headers.host))) throw new Err(403, 'Blocked.');
    }
    ready ??= init().then(() => prices.run(q, tx).catch(e => console.error('price updates', e))).catch(e => { ready = null; throw e }); await ready;
    let b = {}; if (req.method === 'POST') { try { b = await body(req) } catch (e) { throw e instanceof Err ? e : new Err(400, 'Bad request.') } if (!obj(b)) throw new Err(400, 'Bad request.') }
    send(200, await API[key](req, await whoami(req), b, res, url.searchParams));
  } catch (e) { if (!(e instanceof Err)) console.error(e); send(e instanceof Err ? e.status : 500, { error: e instanceof Err ? e.message : 'Something went wrong on the server. Try again.' }) }
};
