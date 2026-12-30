// Sign-in, logins and live data for the web version. The app itself (index.html) asks for "db" and gets the one made here.
{
const LS = { recipes: {}, products: {}, order: {}, settings: {}, counts: {}, trash: {}, backups: {} }, subs = [];
let since = 0, me = null, first = null, busy = false, stopped = false, lastUse = Date.now();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function call(name, data, qs = '') {
  let r; try { r = await fetch('/api/' + name + qs, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : { cache: 'no-store' }) } catch { throw Error('No connection. Check your internet and try again.') }
  const j = await r.json().catch(() => ({})); if (r.ok) return j;
  if (r.status === 401 && me) { stopped = true; location.reload() }
  throw Object.assign(Error(j.error || 'Something went wrong. Try again.'), { status: r.status });
}
// ---- live data: a full copy at the start, then only what changed
const snap = c => ({ docs: Object.entries(LS[c] || {}).map(([id, x]) => ({ id, data: () => structuredClone(x.d) })) });
function take(docs, seqToo) {
  const hit = new Set; for (const { c, i, d, s } of docs) { if (!LS[c]) continue; const o = LS[c][i]; if (o && o.s >= s) continue; if (d) LS[c][i] = { d, s }; else if (o) delete LS[c][i]; else continue; hit.add(c) }
  for (const x of subs) if (hit.has(x.c)) x.f(snap(x.c));
}
async function pull() {
  if (busy || stopped) return; busy = true;
  try { const r = await call('sync', null, '?since=' + since); if (r.role !== me.role) { stopped = true; return location.reload() } since = Math.max(since, r.seq); take(r.docs) } finally { busy = false }
}
for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, () => lastUse = Date.now(), { passive: true, capture: true });
let tick = 0; setInterval(() => { tick++; if (me && first && !document.hidden && (Date.now() - lastUse < 12e4 || tick % 12 === 0)) pull().catch(() => {}) }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && me && first) pull().catch(() => {}) });
const write = async (op, path, data) => { take((await call('write', { ops: [{ op, path, data }] })).docs) };
const db = {
  collection: c => ({ onSnapshot(f, bad) { subs.push({ c, f }); (first ??= pull().catch(e => { first = null; throw e })).then(() => f(snap(c)), e => bad?.(e)) } }),
  doc: path => ({ set: d => write('set', path, d), update: d => write('update', path, d), delete: () => write('delete', path),
    async get() { const [c, i] = path.split('/'), x = c === 'backupdata' ? (await call('doc', null, '?path=' + encodeURIComponent(path))).d : LS[c][i]?.d; return { exists: !!x, data: () => structuredClone(x) } } })
};
// ---- sign in
const box = document.createElement('dialog'); box.id = 'wd'; box.setAttribute('aria-label', 'Sign in');
const css = document.createElement('style'); css.textContent = `#wd{width:min(430px,94vw)}#wd.wide{width:min(560px,94vw)}#wd form,.wf{display:grid;gap:10px;margin-top:12px}#wd h2{margin:0}#wd .red:empty{display:none}#wd.gate::backdrop{background:#f7f4ecd9}.wu{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;padding:10px 12px;border-top:1px solid var(--line);align-items:center}.wu:first-child{border:0}.wu .wb{grid-column:1/-1;display:flex;gap:6px;flex-wrap:wrap}.wu .btn{min-height:32px;font-size:13px;padding:0 12px}.wl{background:#1f1a140a;border-radius:12px;margin:8px 0 4px;max-height:46vh;overflow:auto}#wd h3{font-size:15px;margin:18px 0 4px}#wd .wrow{display:flex;gap:8px;margin-top:14px}#wd .wrow .btn{flex:1}`;
document.head.append(css);
const F = (id, t, x = '') => `<label class="fl">${t}<input id="${id}" ${x}></label>`, say = t => { const e = box.querySelector('#we'); if (e) e.textContent = t };
const val = id => box.querySelector('#' + id).value;
function gate() { box.classList.add('gate'); box.addEventListener('cancel', e => e.preventDefault()); if (!box.isConnected) document.body.append(box); if (!box.open) box.showModal() }
const ready = (async () => {
  let s; for (;;) try { s = await call('me'); break } catch (e) { gate(); await new Promise(go => { box.innerHTML = `<h2>Inman Social Recipes</h2><p style="margin-top:8px">${esc(e.message)}</p><button class="btn" style="width:100%;margin-top:14px">Try again</button>`; box.querySelector('button').onclick = go }) }
  if (s.user) { me = s.user; if (box.open) box.close(); return }
  gate(); await new Promise(ok => {
    box.innerHTML = s.setup ? `<h2>Set up the owner login</h2><p class="sub">You only do this once. The setup code is the one in your hosting settings.</p><form>${F('wc', 'Setup code', 'autocomplete="off" type="password"')}${F('wn', 'Your name', 'autocomplete="name"')}${F('wu', 'Username', 'autocomplete="username" autocapitalize="off" spellcheck="false"')}${F('wp', 'Password, 8 or more characters', 'type="password" autocomplete="new-password"')}<p class="red" id="we" role="alert"></p><button class="btn">Create my login</button></form>`
      : `<h2>Inman Social Recipes</h2><form>${F('wu', 'Username', 'autocomplete="username" autocapitalize="off" spellcheck="false"')}${F('wp', 'Password', 'type="password" autocomplete="current-password"')}<p class="red" id="we" role="alert"></p><button class="btn">Sign in</button></form><p class="sub" style="margin-top:12px">Forgot it? Ask the owner to give you a new password.</p>`;
    box.querySelector('form').onsubmit = async e => { e.preventDefault(); e.stopPropagation(); const b = box.querySelector('form .btn'); b.disabled = true; say('');
      try { me = (await call(s.setup ? 'setup' : 'login', { login: val('wu'), password: val('wp'), ...(s.setup ? { code: val('wc'), name: val('wn') } : {}) })).user; ok() } catch (x) { b.disabled = false; say(x.message) } };
  });
  box.close(); box.innerHTML = '';
})();
// ---- account screens
const T = { owner: 'Owner', manager: 'Manager', cook: 'Cook' }, WHAT = { owner: 'everything', manager: 'recipes, prices, orders and counts', cook: 'search and scale recipes only' };
const ago = t => t ? new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never signed in';
const show = (h, wide) => { box.className = wide ? 'wide' : ''; box.innerHTML = h; if (!box.isConnected) document.body.append(box); if (!box.open) box.showModal(); box.scrollTop = 0 };
const shutB = '<button type="button" class="btn q" data-w="close">Close</button>';
const roleSel = r => `<label class="fl">Type<select id="wr">${Object.keys(T).reverse().map(k => `<option value="${k}"${k === r ? ' selected' : ''}>${T[k]}: ${WHAT[k]}</option>`).join('')}</select></label>`;
let users = [];
async function logins(note) {
  try { users = (await call('users')).users } catch (e) { return show(`<h2>Logins</h2><p class="red">${esc(e.message)}</p><div class="wrow">${shutB}</div>`) }
  show(`<h2>Logins</h2><p class="sub">Turn one off and it stops working right away, on every phone.</p>${note ? `<p style="margin-top:8px" role="status"><strong>${esc(note)}</strong></p>` : ''}<div class="wl">${users.map(u => `<div class="wu"><span><strong>${esc(u.name)}</strong>${u.id === me.id ? ' (you)' : ''}<span class="sub" style="display:block">${T[u.role]}, ${esc(u.login)}. ${u.active ? 'Last used: ' + ago(u.last_seen) : '<span class="red">Turned off</span>'}</span></span>${u.id === me.id ? '<span></span>' : `<button class="btn ${u.active ? 'red' : ''}" data-w="${u.active ? 'off' : 'on'}" data-id="${esc(u.id)}">${u.active ? 'Turn off' : 'Turn on'}</button><span class="wb"><button class="btn q" data-w="edit" data-id="${esc(u.id)}">Change type or password</button></span>`}</div>`).join('')}</div>
<button class="btn" style="width:100%;margin-top:8px" data-w="new">+ Add a login</button><div class="wrow"><button class="btn q" data-w="log">Who changed what</button><button class="btn q" data-w="data">Copy or load data</button></div><div class="wrow">${shutB}</div>`, 1);
}
const W = {
  close() { box.close() },
  new() { show(`<h2>Add a login</h2><form data-f="add">${F('wn', 'Name', 'autocomplete="off"')}${F('wu', 'Username', 'autocomplete="off" autocapitalize="off" spellcheck="false"')}${F('wp', 'Password, 8 or more characters', 'autocomplete="new-password" autocapitalize="off" spellcheck="false"')}${roleSel('cook')}<p class="red" id="we" role="alert"></p><div class="wrow"><button type="button" class="btn q" data-w="list">Back</button><button class="btn">Add</button></div></form>`) },
  edit(b) { const u = users.find(x => x.id === b.dataset.id); show(`<h2>${esc(u.name)}</h2><form data-f="edit" data-id="${esc(u.id)}">${roleSel(u.role)}${F('wp', 'New password (leave empty to keep the old one)', 'autocomplete="new-password" autocapitalize="off" spellcheck="false"')}<p class="red" id="we" role="alert"></p><div class="wrow"><button type="button" class="btn q" data-w="list">Back</button><button class="btn">Save</button></div></form>${u.active ? '' : `<button class="link red" data-w="remove" data-id="${esc(u.id)}">Delete this login</button>`}`) },
  list() { logins() },
  async off(b) { await call('users', { do: 'off', id: b.dataset.id }); logins(users.find(u => u.id === b.dataset.id).name + ' can’t get in anymore') },
  async on(b) { await call('users', { do: 'on', id: b.dataset.id }); logins(users.find(u => u.id === b.dataset.id).name + ' can sign in again') },
  async remove(b) { await call('users', { do: 'remove', id: b.dataset.id }); logins('Login deleted') },
  async log() { const { log } = await call('log'), C = { recipes: 'recipe', products: 'product', order: 'order amount', settings: 'setting', counts: 'inventory', trash: 'trash', orders: 'order' }; show(`<h2>Who changed what</h2><div class="wl">${log.map(l => { const [c, i] = l.path.split('/'), nm = l.label || (c === 'order' || c === 'products' ? LS.products[i]?.d.name : '') || ''; return `<div class="wu"><span><strong>${esc(l.who)}</strong> ${esc(l.op)} ${esc(C[c] || (c === 'login' ? 'login' : ''))} ${esc(nm)}</span><span class="sub">${ago(l.at)}</span></div>` }).join('') || '<p class="note sub">Nothing yet.</p>'}</div><div class="wrow"><button class="btn q" data-w="list">Back</button></div>`, 1) },
  data() { show(`<h2>Copy or load data</h2><p style="margin-top:8px"><strong>Load a file</strong><br><span class="sub">Brings in recipes, products and inventories from an Inman Social file. Anything with the same ID is replaced. Nothing is deleted.</span></p><input id="wx" type="file" accept=".json,application/json" style="margin-top:8px"><p id="wm" class="sub" style="margin-top:8px"></p><p class="red" id="we" role="alert"></p><button class="btn" data-w="load" id="wg" style="width:100%" hidden>Load it</button><p style="margin-top:18px"><strong>Save a copy</strong><br><span class="sub">Downloads everything in the app to this device. It has your prices in it, so keep it private.</span></p><button class="btn q" data-w="save" style="width:100%;margin-top:8px">Download a copy</button><div class="wrow"><button class="btn q" data-w="list">Back</button></div>`) },
  save() { const docs = Object.entries(LS).filter(([c]) => c !== 'backups').flatMap(([c, l]) => Object.entries(l).map(([i, x]) => [c, i, x.d])), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'inman-social', at: Date.now(), docs })], { type: 'application/json' })); a.download = 'inman-social-' + new Date().toLocaleDateString('en-CA') + '.private.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) },
  async load(b) { b.disabled = true; try { if (Object.keys(LS.products).length || Object.keys(LS.recipes).length) { say('Saving a restore point first…'); await self.inmanBackup() } let cur = [], size = 0, n = 0; const send = async () => { if (cur.length) { n += (await call('import', { docs: cur })).n; say(`Loaded ${n} of ${file.length}…`) } cur = []; size = 0 }; for (const d of file) { const k = JSON.stringify(d).length; if (size + k > 15e5 || cur.length > 400) await send(); cur.push(d); size += k } await send(); await pull(); logins(`Loaded ${n} items`) } catch (e) { b.disabled = false; say(e.message) } },
  async password() { show(`<h2>Change your password</h2><form data-f="pw">${F('wo', 'Current password', 'type="password" autocomplete="current-password"')}${F('wp', 'New password, 8 or more characters', 'type="password" autocomplete="new-password"')}<p class="red" id="we" role="alert"></p><div class="wrow">${shutB}<button class="btn">Save</button></div></form>`) },
  async out() { await call('logout', {}).catch(() => {}); stopped = true; location.reload() }
};
let file = [];
box.addEventListener('click', async e => { const b = e.target.closest('[data-w]'); if (!b) return; e.stopPropagation(); try { await W[b.dataset.w](b) } catch (x) { if (box.querySelector('#we')) say(x.message); else alertLine(x.message) } });
const alertLine = m => box.insertAdjacentHTML('beforeend', `<p class="red" role="alert">${esc(m)}</p>`);
box.addEventListener('change', async e => { if (e.target.id !== 'wx') return; say(''); box.querySelector('#wg').hidden = true; box.querySelector('#wm').textContent = ''; try { const j = JSON.parse(await e.target.files[0].text()); if (j.app !== 'inman-social' || !Array.isArray(j.docs)) throw 0; file = j.docs; const n = c => file.filter(d => d[0] === c).length; box.querySelector('#wm').textContent = `This file has ${n('recipes')} recipes, ${n('products')} products and ${n('counts')} inventories.`; box.querySelector('#wg').hidden = false } catch { say('That isn’t an Inman Social file.') } });
box.addEventListener('submit', async e => { const f = e.target.dataset.f; if (!f) return; e.preventDefault(); e.stopPropagation(); const b = e.target.querySelector('.btn:not([type=button])'); b.disabled = true; say('');
  try { if (f === 'add') { const name = val('wn'); await call('users', { do: 'add', name, login: val('wu'), password: val('wp'), role: val('wr') }); logins(name + ' can sign in now') }
    if (f === 'edit') { const id = e.target.dataset.id, u = users.find(x => x.id === id); if (val('wp')) await call('users', { do: 'password', id, password: val('wp') }); if (val('wr') !== u.role) await call('users', { do: 'role', id, role: val('wr') }); logins('Saved') }
    if (f === 'pw') { await call('password', { old: val('wo'), password: val('wp') }); show(`<h2>Password changed</h2><div class="wrow">${shutB}</div>`) } } catch (x) { b.disabled = false; say(x.message) } });
self.inman = { logins, out: W.out, password: W.password, role: () => me?.role, name: () => me?.name };
self.claude = { use: async n => n === 'db' ? (await ready, db) : null };
}
