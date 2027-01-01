// Prices from the morning invoice check. They arrive in prices/updates.json, which is public, so every
// batch is locked for this site only. A batch is a list of invoice lines. All one can do here is:
//  - change the price on a supplier entry that already has that supplier and item number, or
//  - add a line to settings/incoming, where the owner answers "is this that item?".
// A batch can instead be a list of ingredient picks the owner gave in chat. All a pick can do is link one
// ingredient, in one recipe, to an item that is already in the inventory. See picked().
const crypto = require('crypto');
let FILE = { batches: [] }; try { FILE = require('../prices/updates.json') } catch (e) { console.error('price file', e.message) }
const MAX = 0.4, KEEP = 150, bare = s => String(s ?? '').trim().replace(/^0+/, ''), fin = n => typeof n === 'number' && isFinite(n);
const U = { g: ['m', 1], kg: ['m', 1000], oz: ['m', 28.3495], lb: ['m', 453.592], ml: ['v', 1], l: ['v', 1000], tsp: ['v', 4.92892], tbsp: ['v', 14.7868], floz: ['v', 29.5735], cup: ['v', 236.588], pt: ['v', 473.176], qt: ['v', 946.353], gal: ['v', 3785.41], ea: ['c', 1] };
const conv = (q, a, b) => U[a] && U[b] && U[a][0] === U[b][0] ? q * U[a][1] / U[b][1] : null;

// X25519: the site keeps the private half in its database; the public half is short enough to read out
const pubOf = x => crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: Buffer.from(x, 'hex').toString('base64url') }, format: 'jwk' });
const wrap = (priv, pub, id) => Buffer.from(crypto.hkdfSync('sha256', crypto.diffieHellman({ privateKey: priv, publicKey: pub }), Buffer.from(id), Buffer.from('inman prices'), 32));
async function key(q) {
  let [r] = await q('select priv,pub from pricekey2 limit 1');
  if (!r) {
    const k = crypto.generateKeyPairSync('x25519'), pub = Buffer.from(k.publicKey.export({ format: 'jwk' }).x, 'base64url').toString('hex');
    await q('insert into pricekey2(one,priv,pub) values(true,$1,$2) on conflict(one) do nothing', [k.privateKey.export({ type: 'pkcs8', format: 'pem' }), pub]);
    [r] = await q('select priv,pub from pricekey2 limit 1');
  }
  return r;
}
const show = hex => ({ code: hex.match(/.{4}/g).join(' '), check: crypto.createHash('sha256').update(hex).digest('hex').slice(0, 8) });
function lock(obj, hex, id) {
  const e = crypto.generateKeyPairSync('x25519'), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', wrap(e.privateKey, pubOf(hex), id), iv);
  c.setAAD(Buffer.from(id)); const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]), B = b => b.toString('base64');
  return { id, key: Buffer.from(e.publicKey.export({ format: 'jwk' }).x, 'base64url').toString('hex'), iv: B(iv), tag: B(c.getAuthTag()), data: B(data) };
}
function unlock(b, priv) {
  const B = s => Buffer.from(String(s), 'base64'), d = crypto.createDecipheriv('aes-256-gcm', wrap(crypto.createPrivateKey(priv), pubOf(String(b.key)), String(b.id)), B(b.iv));
  d.setAAD(Buffer.from(String(b.id))); d.setAuthTag(B(b.tag)); return JSON.parse(Buffer.concat([d.update(B(b.data)), d.final()]).toString('utf8'));
}

const T = (s, n) => String(s ?? '').slice(0, n);
// a line in the shape we keep, or null when it can't be trusted
function line(x) {
  if (!x || !bare(x.sku) || !T(x.vendor, 60) || !T(x.name, 120) || !U[x.packUnit] || !fin(x.packQty) || x.packQty <= 0 || !fin(x.price) || x.price <= 0 || !fin(x.updated) || x.updated > Date.now() + 2 * 864e5) return null;
  return { vendor: T(x.vendor, 60), sku: T(x.sku, 40), name: T(x.name, 120), pack: T(x.pack, 60), packQty: x.packQty, packUnit: x.packUnit, price: x.price, src: T(x.src || 'Invoice', 60), updated: x.updated };
}
const same = (o, l) => o && o.vendor === l.vendor && [o.sku, ...(Array.isArray(o.skus) ? o.skus : [])].some(s => bare(s) && bare(s) === bare(l.sku));
// The prices a supplier entry had before, newest last, so an inventory can use what was paid as of its date.
const past = o => [...(Array.isArray(o.old) ? o.old : []), { price: o.price, packQty: o.packQty, packUnit: o.packUnit, ...(o.updated ? { updated: o.updated } : {}), ...(o.src ? { src: o.src } : {}), ...(o.hand ? { hand: true } : {}) }].slice(-12);
// An item saved in the app: an invoice price keeps the one it replaces; a price typed by hand counts right away.
function keepOld(old, data) {
  if (!old?.offers || !data?.offers) return data;
  const offers = { ...data.offers };
  for (const [k, n] of Object.entries(offers)) {
    const o = old.offers[k]; if (!o || !n || typeof n !== 'object' || (n.updated || 0) <= (o.updated || 0)) continue;
    if (n.src !== o.src && /^(Invoice|Order) /.test(n.src || '')) { const { hand, ...r } = n; offers[k] = { ...r, old: past(o) } }
    else if (n.price !== o.price || n.packQty !== o.packQty || n.packUnit !== o.packUnit) offers[k] = { ...n, hand: true };
  }
  return { ...data, offers };
}
// what to do with a line that matched supplier entry o: 'old', 'pack', 'jump', or the new price for that entry's own pack
function judge(l, o) {
  if ((o.updated || 0) > l.updated) return 'old';
  const q = conv(l.packQty, l.packUnit, o.packUnit); if (q == null || !(o.packQty > 0) || Math.abs(q - o.packQty) > o.packQty * .01) return 'pack';
  return o.price > 0 && Math.abs(l.price - o.price) / o.price > MAX ? 'jump' : l.price;
}
// a pick: in this recipe, the ingredient with this name is this supplier's item. swap is an item number it may replace.
function pick(x) {
  if (!x || !/^[A-Za-z0-9_.-]{1,120}$/.test(x.rid || '') || !T(x.recipe, 120) || !T(x.name, 120) || !T(x.vendor, 60) || !bare(x.sku)) return null;
  return { rid: x.rid, recipe: T(x.recipe, 120), name: T(x.name, 120), vendor: T(x.vendor, 60), sku: T(x.sku, 40), ...(bare(x.swap) ? { swap: T(x.swap, 40) } : {}) };
}
const low = s => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
// The recipe's ingredients with the pick made, null if nothing fits, or the same list if it was already right.
// Same result as tapping the item under Needs prices: amount, unit and note stay as they are.
function picked(ings, p, id, swap) {
  let hit = 0; const out = ings.map(i => {
    if (!i || i.rid || i.pr) return i;
    if (i.need && !i.pid && low(i.name) === low(p.name)) { hit++; return { pid: id, qty: i.qty, unit: i.unit, ...(i.note ? { note: i.note } : {}) } }
    if (swap && i.pid === swap) { hit++; return { ...i, pid: id } }
    return i;
  });
  return hit ? out : ings.some(i => i && i.pid === id) ? ings : null;
}
async function runPicks(tx, b, picks) {
  await tx(async sql => {
    await sql('select pg_advisory_xact_lock(7102)'); if ((await sql('select 1 from pricebatch where id=$1', [b.id])).length) return;
    const P = (await sql('select id,data from docs where coll=\'products\' and not deleted')).filter(r => !r.data.off && !r.data.prep);
    const item = (vendor, sku) => { const l = P.filter(r => Object.values(r.data.offers || {}).some(o => same(o, { vendor, sku }))); return l.length === 1 ? l[0] : null };
    let n = 0, not = 0;
    for (const p of picks.map(pick)) {
      const to = p && item(p.vendor, p.sku), [r] = to ? await sql('select data from docs where coll=\'recipes\' and id=$1 and not deleted for update', [p.rid]) : [];
      if (!r || low(r.data.name) !== low(p.recipe) || !Array.isArray(r.data.ings)) { not++; continue }
      const ings = picked(r.data.ings, p, to.id, p.swap ? item(p.vendor, p.swap)?.id : null); if (!ings) { not++; continue }
      n++; if (ings === r.data.ings) continue;
      await sql('update docs set data=$2,seq=nextval(\'doc_seq\'),updated=now() where coll=\'recipes\' and id=$1', [p.rid, JSON.stringify({ ...r.data, ings })]);
      await sql('insert into log(who,op,path,label) values(\'Claude\',\'changed\',$1,$2)', ['recipes/' + p.rid, T(`${r.data.name}: ${p.name} is ${to.data.name}`, 110)]);
    }
    await sql('insert into pricebatch(id,applied,skipped,ok) values($1,$2,$3,true)', [b.id, n, not]);
  });
}
async function run(q, tx) {
  const L = (FILE.batches || []).filter(b => /^[\w-]{6,60}$/.test(b?.id || '')); if (!L.length) return;
  const have = new Set((await q('select id from pricebatch where id=any($1)', [L.map(b => b.id)])).map(r => r.id)), todo = L.filter(b => !have.has(b.id)); if (!todo.length) return;
  const { priv } = await key(q);
  for (const b of todo) {
    let lines, picks; try { ({ lines, picks } = unlock(b, priv)); if (!Array.isArray(lines || picks) || (lines && picks) || (lines || picks).length > 1000) throw Error('bad list') } catch (e) { console.error('price batch', b.id, e.message); await q('insert into pricebatch(id,applied,skipped,ok) values($1,0,0,false) on conflict(id) do nothing', [b.id]); continue }
    if (picks) { await runPicks(tx, b, picks); continue }
    await tx(async sql => {
      await sql('select pg_advisory_xact_lock(7102)'); if ((await sql('select 1 from pricebatch where id=$1', [b.id])).length) return;
      const P = Object.fromEntries((await sql('select id,data from docs where coll=\'products\' and not deleted for update')).map(r => [r.id, r.data])), log = (op, path, label) => sql('insert into log(who,op,path,label) values(\'Invoice check\',$1,$2,$3)', [op, path, T(label, 110)]);
      const [s] = await sql('select data from docs where coll=\'settings\' and id=\'incoming\' and not deleted for update'), inc = { list: [], no: [], ...(s?.data || {}) }, tag = l => l.vendor + '|' + bare(l.sku), no = new Set(inc.no), touched = new Set();
      let n = 0, ask = 0, bad = 0, changed = false;
      for (const l of lines.map(line).sort((x, y) => (x?.updated || 0) - (y?.updated || 0))) {
        if (!l) { bad++; continue }
        const hit = Object.entries(P).flatMap(([id, p]) => Object.entries(p.offers || {}).filter(([, o]) => same(o, l)).map(([k, o]) => [id, k, o]));
        let why = hit.length > 1 ? 'two' : hit.length ? '' : 'new', id, k;
        if (hit.length === 1) {
          const o = hit[0][2]; [id, k] = hit[0]; const r = judge(l, o);
          if (r === 'old') continue;
          if (typeof r === 'number') {
            const p = P[id], { hand, ...o1 } = o, nw = { ...o1, ...(l.updated > (o.updated || 0) ? { old: past(o) } : {}), price: r, updated: l.updated, src: l.src, ...(r !== o.price ? { prev: o.price } : {}) };
            P[id] = { ...p, offers: { ...p.offers, [k]: nw } }; touched.add(id); n++; if (r !== o.price) await log('changed', 'products/' + id, `${p.name}: $${o.price} to $${r}`);
            const a = inc.list.length; inc.list = inc.list.filter(x => tag(x) !== tag(l)); if (a !== inc.list.length) changed = true; continue;
          }
          why = r;
        }
        if (why === 'new' && no.has(tag(l))) continue;
        const was = inc.list.find(x => tag(x) === tag(l)); if (was && was.updated > l.updated) continue;
        inc.list = [...inc.list.filter(x => tag(x) !== tag(l)), { ...l, why, ...(id ? { pid: id, offer: k } : {}) }]; ask++; changed = true;
      }
      for (const id of touched) await sql('update docs set data=$2,seq=nextval(\'doc_seq\'),updated=now() where coll=\'products\' and id=$1', [id, JSON.stringify(P[id])]);
      if (changed) { inc.list = inc.list.slice(-KEEP); await sql('insert into docs(coll,id,data,seq) values(\'settings\',\'incoming\',$1,nextval(\'doc_seq\')) on conflict(coll,id) do update set data=$1,seq=nextval(\'doc_seq\'),deleted=false,updated=now()', [JSON.stringify(inc)]) }
      await sql('insert into pricebatch(id,applied,skipped,ok) values($1,$2,$3,true)', [b.id, n, ask + bad]);
    });
  }
}
const SQL = `
      create table if not exists pricekey2(one boolean primary key default true check(one), priv text not null, pub text not null);
      create table if not exists pricebatch(id text primary key, applied int not null, skipped int not null, ok boolean not null, at timestamptz not null default now());`;
module.exports = { SQL, run, key, show, lock, unlock, line, pick, judge, same, keepOld };
