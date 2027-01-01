const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/calc.js');

const S = { target: 1500 };

const car = {
  year: '2015', make: 'Honda', model: 'Civic',
  price: 2000, fees: 400, tow: 150, boughtDate: '2027-01-01',
  costs: [
    { type: 'part', amount: 300 }, { type: 'labor', amount: 200 }, { type: 'title', amount: 90 },
  ],
  sold: null,
};

test('total invested adds price, fees, tow and every cost', () => {
  assert.strictEqual(C.invested(car), 2000 + 400 + 150 + 300 + 200 + 90);
  assert.strictEqual(C.profit(car), null);
});

test('profit once sold, green or red', () => {
  const won = { ...car, sold: { price: 5000, date: '2027-01-21' } };
  assert.strictEqual(C.profit(won), 5000 - 3140);
  assert.strictEqual(C.daysHeld(won), 20);
  const lost = { ...car, sold: { price: 2500, date: '2027-01-11' } };
  assert.ok(C.profit(lost) < 0);
});

test('days held counts to today while unsold', () => {
  assert.strictEqual(C.daysHeld(car, new Date(2027, 0, 11, 15).getTime()), 10);
  assert.strictEqual(C.daysHeld({ ...car, boughtDate: '' }), null);
});

test('home totals: money tied up and total profit', () => {
  const t = C.totals([
    car,
    { ...car, sold: { price: 5000, date: '2027-01-21' } },
    { ...car, sold: { price: 3000, date: '2027-01-21' } },
  ]);
  assert.strictEqual(t.inProgress, 1);
  assert.strictEqual(t.sold, 2);
  assert.strictEqual(t.tiedUp, 3140);
  assert.strictEqual(t.profit, (5000 - 3140) + (3000 - 3140));
});

test('money text and dollar signs in input', () => {
  assert.strictEqual(C.num('$1,234.50'), 1234.5);
  assert.strictEqual(C.money(-3.456), '-$3.46');
  assert.strictEqual(C.money(12000), '$12,000');
  assert.strictEqual(C.money(12.5), '$12.50');
  assert.strictEqual(C.money(12.5, false), '$13');
});

test('good deal: Copart fees, storage and tow are added', () => {
  const d = { bid: 2000, source: 'Copart', towMiles: 50, storageDays: 5, extra: 1500, resale: 7000, damage: 'rear' };
  const r = C.checkDeal(d, S);
  // $2,000 bid sits in the $2,000-$3,999.99 tier: 500 buyer + 110 online, + gate 95, env 15, title 20
  assert.strictEqual(r.auctionFees, 500 + 110 + 95 + 15 + 20);
  assert.strictEqual(r.storage.amount, 2 * 40); // 5 days, 3 free, $40 a day
  assert.strictEqual(r.tow, 150); // 50 miles x $3
  assert.strictEqual(r.profit, 7000 - (2000 + 740 + 80 + 150 + 1500));
  assert.strictEqual(r.verdict, 'good');
  // max bid leaves at least the target, and one dollar more does not
  const at = C.checkDeal({ ...d, bid: r.maxBid }, S);
  const over = C.checkDeal({ ...d, bid: r.maxBid + 1 }, S);
  assert.ok(at.profit >= 1500, String(at.profit));
  assert.ok(over.profit < 1500, String(over.profit));
});

test('fee tiers grow with the bid, and your own chart wins', () => {
  assert.strictEqual(C.auctionFees(800, 'Copart', S).lines[0].amount, 275);
  assert.strictEqual(C.auctionFees(20000, 'Copart', S).lines[0].amount, 1500); // 7.5% over $15k
  assert.strictEqual(C.auctionFees(800, 'IAA', S).lines[0].amount, 260);
  assert.strictEqual(C.auctionFees(800, 'Other', S).total, 0);
  const mine = { fees: { copart: { tiers: [null, null, [null, 300, null]], gate: 0 } } };
  const f = C.auctionFees(800, 'Copart', mine);
  assert.strictEqual(f.lines[0].amount, 300);
  assert.ok(!f.lines.some((l) => l.label === 'Gate fee'));
});

test('tow: flat price wins, miles use the minimum', () => {
  assert.strictEqual(C.towCost('250', 100, S).amount, 250);
  assert.strictEqual(C.towCost('', 10, S).amount, 100);
  assert.strictEqual(C.towCost('', 0, S).amount, 0);
  assert.strictEqual(C.storageCost(2, S).amount, 0);
});

test('losing money is a pass', () => {
  const r = C.checkDeal({ bid: 5000, tow: 200, resale: 5000 }, S);
  assert.strictEqual(r.verdict, 'pass');
});

test('front damage wants more room than the target', () => {
  // profit 1800: good with rear damage, only tight with front damage
  const base = { bid: 2000, fees: 400, tow: 200, extra: 600, resale: 5000 };
  assert.strictEqual(C.checkDeal({ ...base, damage: 'rear' }, S).verdict, 'good');
  const f = C.checkDeal({ ...base, damage: 'front' }, S);
  assert.strictEqual(f.risk, 'red');
  assert.strictEqual(f.verdict, 'tight');
});

test('typed fees win over the estimate, and max bid uses them', () => {
  const r = C.checkDeal({ bid: 1000, fees: 500, resale: 4000 }, S);
  assert.strictEqual(r.fees, 500);
  assert.strictEqual(r.maxBid, 4000 - 500 - 1500);
});

test('bad checklist items add typical repair costs, scaled by car size', () => {
  const checks = { radiator: 'bad', fbumper: 'bad', headlight: 'bad', tires: 'good' };
  const mid = C.repairEstimate(checks, 'mid', 'diy', {});
  assert.strictEqual(mid.total, 150 + 150 + 100);
  const suv = C.repairEstimate(checks, 'suv', 'diy', {});
  assert.strictEqual(suv.total, Math.round(150 * 1.25) * 2 + Math.round(100 * 1.25));
  const shop = C.repairEstimate(checks, 'mid', 'shop', {});
  assert.strictEqual(shop.total, 450 + 600 + 250);
  // your own price wins
  const mine = C.repairEstimate(checks, 'mid', 'diy', { radiator: { diy: 90 } });
  assert.strictEqual(mine.total, 90 + 150 + 100);
  // battery does not scale with car size
  assert.strictEqual(C.repairEstimate({ battery: 'bad' }, 'lux', 'diy', {}).total, 150);
});

test('checklist repairs flow into the deal and its verdict', () => {
  const r = C.checkDeal({ bid: 2000, fees: 400, tow: 200, resale: 6000, checks: { fbumper: 'bad', hood: 'bad' } }, S);
  assert.strictEqual(r.repair, 350);
  assert.strictEqual(r.profit, 6000 - 2950);
  assert.strictEqual(r.repairLines.length, 2);
});

test('a big problem on the checklist makes it risky; two big ones is a pass', () => {
  const base = { bid: 1000, fees: 300, tow: 100, resale: 9000 };
  const one = C.checkDeal({ ...base, checks: { trans: 'bad' } }, S);
  assert.strictEqual(one.risk, 'red');
  assert.strictEqual(one.verdict, 'good'); // the numbers still carry it
  const two = C.checkDeal({ ...base, checks: { trans: 'bad', frame: 'bad' } }, S);
  assert.strictEqual(two.verdict, 'pass');
});

test('no resale yet: checklist and damage decide', () => {
  assert.strictEqual(C.checkDeal({ bid: 1500, damage: 'rear', checks: { tires: 'good' } }, S).verdict, 'good');
  assert.strictEqual(C.checkDeal({ bid: 1500, damage: 'wontstart' }, S).verdict, 'tight');
  assert.strictEqual(C.checkDeal({ bid: 1500, damage: 'flood' }, S).verdict, 'pass');
  assert.strictEqual(C.checkDeal({ bid: 1500, checks: { engine: 'bad' } }, S).verdict, 'pass');
});

test('every damage choice has a green, yellow or red sign', () => {
  for (const d of C.DAMAGE) assert.ok(['green', 'yellow', 'red'].includes(d.risk), d.id);
  assert.strictEqual(C.damageInfo('rear').risk, 'green');
  assert.strictEqual(C.damageInfo('front').risk, 'red');
});

test('part links search for the car and the part', () => {
  const links = C.partLinks('radiator', C.splitName('2015 Honda Civic'));
  const amazon = links.find((l) => l.name === 'Amazon');
  assert.strictEqual(amazon.url, 'https://www.amazon.com/s?k=2015%20Honda%20Civic%20radiator');
  assert.strictEqual(links.find((l) => l.name === 'RockAuto').url, 'https://www.rockauto.com/en/catalog/honda,2015,civic');
  for (const l of links) assert.ok(l.url.startsWith('https://'), l.url);
  assert.deepStrictEqual(C.splitName('2012 Ford F-150 XLT'), { year: '2012', make: 'Ford', model: 'F-150 XLT' });
});
