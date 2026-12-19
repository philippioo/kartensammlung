// Lädt einmal täglich die One-Piece-Kartenpreise von tcgcsv.com (TCGplayer-Daten) und schreibt data/onepiece.json
import { writeFile, readFile, mkdir } from 'node:fs/promises';
await mkdir('data', { recursive: true });
const UA = { 'User-Agent': 'Kartensammlung/1.0 (github.com/philippioo/kartensammlung)' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(u) { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
const res = x => x.results ?? x;

const cats = res(await get('https://tcgcsv.com/tcgplayer/categories'));
const cat = cats.find(c => /one piece/i.test(c.name) || /one piece/i.test(c.displayName || ''));
if (!cat) throw new Error('One-Piece-Kategorie nicht gefunden');
const groups = res(await get(`https://tcgcsv.com/tcgplayer/${cat.categoryId}/groups`));
let usdEur = 0.92;
try { const fx = await (await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR', { headers: UA })).json(); if (fx?.rates?.EUR) usdEur = fx.rates.EUR; }
catch { try { usdEur = JSON.parse(await readFile('data/onepiece.json', 'utf8')).usdEur || usdEur; } catch {} }

const cards = [];
for (const g of groups) {
  await sleep(150);
  let products, prices;
  try { products = res(await get(`https://tcgcsv.com/tcgplayer/${cat.categoryId}/${g.groupId}/products`)); await sleep(150);
        prices = res(await get(`https://tcgcsv.com/tcgplayer/${cat.categoryId}/${g.groupId}/prices`)); }
  catch (e) { console.warn('Gruppe übersprungen', g.name, e.message); continue; }
  const byId = new Map();
  for (const p of prices) { if (!byId.has(p.productId)) byId.set(p.productId, []); byId.get(p.productId).push(p); }
  for (const p of products) {
    const ext = Object.fromEntries((p.extendedData || []).map(e => [e.name, e.value]));
    const n = String(ext.Number || '').toUpperCase().trim();
    if (!n) continue;
    const v = (byId.get(p.productId) || []).map(x => ({ t: x.subTypeName, m: x.marketPrice ?? null, l: x.lowPrice ?? null, d: x.midPrice ?? null }));
    if (!v.length) continue;
    cards.push({ id: p.productId, n, name: p.name, r: ext.Rarity || '', g: g.name, v });
  }
}
await writeFile('data/onepiece.json', JSON.stringify({ updated: new Date().toISOString(), usdEur, quelle: 'tcgcsv.com (TCGplayer)', cards }));
console.log(`${cards.length} One-Piece-Karten gespeichert, USD→EUR ${usdEur}`);
