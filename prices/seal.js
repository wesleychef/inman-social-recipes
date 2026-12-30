// Locks a list of invoice lines and adds it to prices/updates.json. Prints the batch id.
// Use: node prices/seal.js /path/outside/the/repo/lines.json
// lines.json: {"lines":[{"vendor","sku","name","pack","packQty","packUnit","price","src","updated"}]}
//   price is for the whole pack; packUnit is g kg oz lb ml l tsp tbsp floz cup pt qt gal ea; updated is ms.
// Never save the unlocked list inside this repository. It is public.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { lock, line } = require('../api/_prices.js');
const src = path.resolve(process.argv[2] || ''), repo = path.resolve(__dirname, '..'), out = path.join(__dirname, 'updates.json');
if (!process.argv[2] || src.startsWith(repo + path.sep)) { console.error('Give a file outside the repository.'); process.exit(1) }
const { lines } = JSON.parse(fs.readFileSync(src, 'utf8')); if (!Array.isArray(lines) || !lines.length) { console.error('No lines.'); process.exit(1) }
lines.forEach((l, i) => { if (!line(l)) { console.error(`Line ${i + 1} is missing something or has a bad number: ${l?.name || ''}`); process.exit(1) } });
const { code, check } = JSON.parse(fs.readFileSync(path.join(__dirname, 'site-key.json'), 'utf8')), hex = code.replace(/\s/g, '');
if (!/^[0-9a-f]{64}$/.test(hex) || crypto.createHash('sha256').update(hex).digest('hex').slice(0, 8) !== check) { console.error('site-key.json is wrong.'); process.exit(1) }
const id = 'p-' + new Date().toISOString().slice(0, 10) + '-' + crypto.randomBytes(4).toString('hex'), file = JSON.parse(fs.readFileSync(out, 'utf8'));
file.batches = [...file.batches, lock({ lines: lines.map(line) }, hex, id)].slice(-20);
fs.writeFileSync(out, JSON.stringify(file, null, 1) + '\n'); console.log(id);
