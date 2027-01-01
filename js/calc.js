// ---------------------------------------------------------------------------
// calc.js - the math. No screen code here, so it is easy to check.
//
// A car you flip:
//   total invested = price paid + auction/buyer fees + tow + every repair
//                    and other cost you log
//   profit         = sale price - total invested   (only once it's sold)
//   days held      = from the day you bought it to the day you sold it
//                    (or to today if it's not sold yet)
//
// "Good deal?" check (before you bid):
//   fees     = auction buyer fee (grows with the bid) + online bid fee +
//              gate, environmental and title fees + storage past the free
//              days. Typical Copart/IAA charts you can edit, or type your own.
//   tow      = miles x rate (with a minimum), or a flat amount
//   repairs  = typical cost of each checklist item you mark Bad
//              (parts only, or shop price), bigger for SUVs and luxury cars
//   profit   = resale - (bid + fees + tow + repairs)
//   max bid  = the highest bid that still leaves your target profit
//   Risky damage (front, flood, fire...) or bad checklist items want more
//   room than your target. With no resale price, the checklist and damage
//   sign decide alone.
// Repair prices are built-in typical numbers you can change in Settings.
// Resale is always your number. Nothing here looks up prices anywhere.
// ---------------------------------------------------------------------------
(function (root) {
  'use strict';

  // Turns "$1,234.50" or " 900 " into a number. Blank or junk becomes 0.
  function num(v) {
    const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function money(n, cents) {
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(n);
    const digits = cents === false || (cents !== true && Number.isInteger(Math.round(abs * 100) / 100))
      ? 0 : 2;
    const s = abs.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return sign + '$' + s;
  }

  // ---------- Cars you own ----------

  const DAY = 24 * 60 * 60 * 1000;

  // "2027-01-05" -> time at local midnight. Blank -> null.
  function parseDate(s) {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]).getTime();
  }

  function costsTotal(car) {
    let t = 0;
    for (const c of car.costs || []) t += Math.max(0, num(c.amount));
    return t;
  }

  function buyTotal(car) {
    return Math.max(0, num(car.price)) + Math.max(0, num(car.fees)) + Math.max(0, num(car.tow));
  }

  function invested(car) { return buyTotal(car) + costsTotal(car); }

  function isSold(car) { return !!(car.sold && car.sold.price !== '' && car.sold.price != null); }

  function profit(car) { return isSold(car) ? num(car.sold.price) - invested(car) : null; }

  function daysHeld(car, now) {
    const start = parseDate(car.boughtDate);
    if (start == null) return null;
    const end = isSold(car) && parseDate(car.sold.date) != null
      ? parseDate(car.sold.date)
      : new Date(new Date(now == null ? Date.now() : now).setHours(0, 0, 0, 0)).getTime();
    return Math.max(0, Math.round((end - start) / DAY));
  }

  // Costs grouped by kind, for the car page.
  function costsByType(car) {
    const out = {};
    for (const c of car.costs || []) out[c.type] = (out[c.type] || 0) + Math.max(0, num(c.amount));
    return out;
  }

  // Home screen totals.
  function totals(cars) {
    const t = { inProgress: 0, sold: 0, tiedUp: 0, profit: 0, soldFor: 0 };
    for (const car of cars) {
      if (isSold(car)) { t.sold += 1; t.profit += profit(car); t.soldFor += num(car.sold.price); }
      else { t.inProgress += 1; t.tiedUp += invested(car); }
    }
    return t;
  }

  function carName(car) {
    const n = [car.year, car.make, car.model].map((x) => String(x || '').trim()).filter(Boolean).join(' ');
    return n || 'Car';
  }

  // ---------- "Good deal?" check ----------

  // Damage kinds. green = usually an easier flip, yellow = could be small or
  // could be big, red = engine/radiator, water or structure risk.
  const DAMAGE = [
    { id: 'rear', label: 'Rear', risk: 'green', why: 'Rear damage usually misses the engine and radiator.' },
    { id: 'side', label: 'Side', risk: 'green', why: 'Side damage is usually doors and panels.' },
    { id: 'minor', label: 'Minor dents / scratches', risk: 'green', why: 'Minor dents and scratches are usually cheap fixes.' },
    { id: 'hail', label: 'Hail', risk: 'green', why: 'Hail is mostly cosmetic.' },
    { id: 'wontstart', label: "Won't start", risk: 'yellow', why: "Won't start can be a dead battery or a dead engine. Check before you bid high." },
    { id: 'mechanical', label: 'Mechanical', risk: 'yellow', why: 'Mechanical problems can be small or big. Price in a worst case.' },
    { id: 'front', label: 'Front', risk: 'red', why: 'Front damage can hit the engine, radiator and airbags.' },
    { id: 'frame', part: null, label: 'Frame damage', risk: 'red', why: 'Frame damage is hard to fix and lowers resale.' },
    { id: 'flood', part: null, label: 'Flood / water', risk: 'red', why: 'Flood cars get electrical problems that show up later.' },
    { id: 'fire', label: 'Fire', risk: 'red', why: 'Fire damage often ruins wiring and hidden parts.' },
    { id: 'rollover', label: 'Rollover / roof', risk: 'red', why: 'Rollover means roof and structure damage.' },
  ];

  const TITLES = [
    { id: 'clean', label: 'Clean' },
    { id: 'salvage', label: 'Salvage' },
    { id: 'rebuilt', label: 'Rebuilt' },
    { id: 'other', label: 'Other / not sure' },
  ];

  // The quick look-over before you bid. Each item you mark Bad adds a
  // TYPICAL repair cost (a rough average, not a quote):
  //   diy  = parts only, when you do the work yourself (used/aftermarket parts)
  //   shop = parts and labor at a shop
  // big = a deal-breaker kind of problem. scale = cost goes up for bigger or
  // fancier cars. You can change every price in Settings.
  const CHECKLIST = [
    { id: 'frame', label: 'Frame', big: true, diy: 1500, shop: 4000, scale: true, bad: 'Frame looks bent or damaged.' },
    { id: 'engine', part: 'engine assembly', label: 'Engine / runs and drives', big: true, diy: 1800, shop: 4000, scale: true, bad: 'Engine or run-and-drive is a problem (priced as a used engine).' },
    { id: 'trans', part: 'transmission', label: 'Transmission', big: true, diy: 1200, shop: 3000, scale: true, bad: 'Transmission is a problem (priced as a used one).' },
    { id: 'flood', label: 'No flood / water signs', big: true, diy: 1000, shop: 3000, scale: true, bad: 'There are flood or water signs.' },
    { id: 'airbags', part: 'airbag', label: 'Airbags', big: true, diy: 800, shop: 2000, scale: true, bad: 'Airbags are out. Those are expensive to replace.' },
    { id: 'radiator', part: 'radiator', label: 'Radiator', big: false, diy: 150, shop: 450, scale: true, bad: 'Radiator needs replacing.' },
    { id: 'battery', part: 'battery', label: 'Battery', big: false, diy: 150, shop: 200, scale: false, bad: 'Battery is dead.' },
    { id: 'tires', part: 'tires', label: 'Tires (set of 4)', big: false, diy: 400, shop: 600, scale: true, bad: 'Tires need replacing.' },
    { id: 'brakes', part: 'brake pads and rotors', label: 'Brakes', big: false, diy: 120, shop: 350, scale: true, bad: 'Brakes need work.' },
    { id: 'fbumper', part: 'front bumper cover', label: 'Front bumper', big: false, diy: 150, shop: 600, scale: true, bad: 'Front bumper is damaged.' },
    { id: 'rbumper', part: 'rear bumper cover', label: 'Rear bumper', big: false, diy: 150, shop: 600, scale: true, bad: 'Rear bumper is damaged.' },
    { id: 'headlight', part: 'headlight assembly', label: 'Headlight', big: false, diy: 100, shop: 250, scale: true, bad: 'A headlight is broken.' },
    { id: 'taillight', part: 'tail light assembly', label: 'Taillight', big: false, diy: 60, shop: 150, scale: true, bad: 'A taillight is broken.' },
    { id: 'hood', part: 'hood', label: 'Hood', big: false, diy: 200, shop: 700, scale: true, bad: 'Hood is damaged.' },
    { id: 'fender', part: 'fender', label: 'Fender', big: false, diy: 100, shop: 500, scale: true, bad: 'A fender is damaged.' },
    { id: 'door', part: 'door', label: 'Door', big: false, diy: 200, shop: 800, scale: true, bad: 'A door is damaged.' },
    { id: 'windshield', part: 'windshield', label: 'Windshield', big: false, diy: 250, shop: 400, scale: true, bad: 'Windshield is cracked.' },
    { id: 'mirror', part: 'side mirror', label: 'Side mirror', big: false, diy: 60, shop: 200, scale: true, bad: 'A side mirror is broken.' },
    { id: 'paint', part: 'touch up paint', label: 'Paint', big: false, diy: 300, shop: 1500, scale: true, bad: 'Paint needs work.' },
    { id: 'interior', part: null, label: 'Interior', big: false, diy: 200, shop: 500, scale: true, bad: 'Interior needs work.' },
    { id: 'keys', part: 'key fob', label: 'Keys', big: false, diy: 100, shop: 250, scale: true, bad: 'No keys. Plan for a key and programming.' },
    { id: 'title', part: null, label: 'Title', big: false, diy: 0, shop: 0, scale: false, bad: 'Title has a problem. Check it before you bid.' },
  ];

  // Bigger or fancier cars cost more to fix.
  const CAR_TYPES = [
    { id: 'small', label: 'Small car', factor: 0.9 },
    { id: 'mid', label: 'Midsize car', factor: 1 },
    { id: 'suv', label: 'SUV / truck', factor: 1.25 },
    { id: 'lux', label: 'Luxury / European', factor: 1.6 },
  ];

  function carTypeFactor(id) { const t = CAR_TYPES.find((x) => x.id === id); return t ? t.factor : 1; }

  // The price you set in Settings wins over the built-in one.
  function itemCost(item, mode, costs) {
    const mine = costs && costs[item.id];
    const key = mode === 'shop' ? 'shop' : 'diy';
    if (mine && mine[key] !== '' && mine[key] != null && Number.isFinite(Number(mine[key]))) return Math.max(0, Number(mine[key]));
    return item[key];
  }

  // Adds up the typical repair cost of every item marked Bad.
  // Returns { total, lines: [{ id, label, part, amount }] }
  function repairEstimate(checks, carType, mode, costs) {
    const f = carTypeFactor(carType);
    const lines = [];
    let total = 0;
    for (const item of CHECKLIST) {
      if (!checks || checks[item.id] !== 'bad') continue;
      const base = itemCost(item, mode, costs);
      const amount = Math.round(item.scale ? base * f : base);
      lines.push({ id: item.id, label: item.label, part: item.part, amount });
      total += amount;
    }
    return { total, lines };
  }

  // How much profit you want before calling it good, by risk.
  const RISK_ROOM = { green: 1, yellow: 1.25, red: 1.5 };
  const RISK_ORDER = ['green', 'yellow', 'red'];
  function worse(a, b) { return RISK_ORDER.indexOf(a) >= RISK_ORDER.indexOf(b) ? a : b; }

  function damageInfo(id) { return DAMAGE.find((d) => d.id === id) || null; }

  // ---------- Auction fees, storage and tow ----------
  // TYPICAL fees, not the auction's exact chart. Copart and IAA change their
  // fees and they differ by member type and title, so check the listing.
  // tiers: [bid up to, buyer fee, online bid fee]. Above the last tier the
  // buyer fee is topPct % of the bid.
  const FEE_DEFAULTS = {
    copart: {
      label: 'Copart',
      tiers: [
        [99.99, 25, 0], [499.99, 160, 50], [999.99, 275, 65], [1499.99, 350, 85], [1999.99, 400, 95],
        [3999.99, 500, 110], [5999.99, 625, 125], [7999.99, 725, 145], [14999.99, 850, 160],
      ],
      topPct: 7.5, topOnline: 160,
      gate: 95, env: 15, title: 20,
    },
    iaa: {
      label: 'IAA',
      tiers: [
        [99.99, 25, 0], [499.99, 150, 50], [999.99, 260, 65], [1499.99, 335, 80], [1999.99, 385, 90],
        [3999.99, 480, 105], [5999.99, 600, 120], [7999.99, 700, 140], [14999.99, 825, 155],
      ],
      topPct: 7, topOnline: 155,
      gate: 95, env: 15, title: 20,
    },
  };
  // Storage after the free days, and towing.
  const YARD_DEFAULTS = { freeDays: 3, storagePerDay: 40, towPerMile: 3, towMin: 100 };

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  // The fee chart in use: yours (from Settings or the check page) or the default.
  function feeTable(source, settings) {
    const key = source === 'IAA' || source === 'iaa' ? 'iaa' : source === 'Copart' || source === 'copart' ? 'copart' : null;
    if (!key) return null;
    const mine = settings && settings.fees && settings.fees[key];
    const t = clone(FEE_DEFAULTS[key]);
    if (mine) {
      for (const k of ['topPct', 'topOnline', 'gate', 'env', 'title']) if (mine[k] != null && mine[k] !== '') t[k] = num(mine[k]);
      if (Array.isArray(mine.tiers)) {
        mine.tiers.forEach((row, i) => {
          if (!t.tiers[i] || !Array.isArray(row)) return;
          if (row[1] != null && row[1] !== '') t.tiers[i][1] = num(row[1]);
          if (row[2] != null && row[2] !== '') t.tiers[i][2] = num(row[2]);
        });
      }
    }
    t.key = key;
    return t;
  }

  function yard(settings) {
    const y = Object.assign({}, YARD_DEFAULTS);
    const mine = settings && settings.yard;
    if (mine) for (const k in y) if (mine[k] != null && mine[k] !== '') y[k] = Math.max(0, num(mine[k]));
    return y;
  }

  // Auction fees for a bid: [{ label, amount }] and total.
  function auctionFees(bid, source, settings) {
    const t = feeTable(source, settings);
    bid = Math.max(0, num(bid));
    if (!t || bid <= 0) return { lines: [], total: 0 };
    let buyer, online;
    const row = t.tiers.find((r) => bid <= r[0]);
    if (row) { buyer = row[1]; online = row[2]; }
    else { buyer = Math.round(bid * t.topPct) / 100; online = t.topOnline; }
    const lines = [
      { label: t.label + ' buyer fee', amount: buyer },
      { label: 'Online bid fee', amount: online },
      { label: t.key === 'iaa' ? 'Service fee' : 'Gate fee', amount: t.gate },
      { label: 'Environmental fee', amount: t.env },
      { label: 'Title / doc fee', amount: t.title },
    ].filter((l) => l.amount > 0);
    return { lines, total: lines.reduce((a, l) => a + l.amount, 0) };
  }

  // Storage: days until pickup past the free days, times the daily rate.
  function storageCost(days, settings) {
    const y = yard(settings);
    const d = Math.max(0, Math.round(num(days)));
    const paid = Math.max(0, d - y.freeDays);
    return { days: d, paidDays: paid, perDay: y.storagePerDay, amount: paid * y.storagePerDay };
  }

  // Tow: a flat amount you type wins; otherwise miles x rate (with a minimum).
  function towCost(flat, miles, settings) {
    const y = yard(settings);
    if (flat != null && String(flat).trim() !== '') return { amount: Math.max(0, num(flat)), miles: null, flat: true };
    const m = Math.max(0, num(miles));
    if (m <= 0) return { amount: 0, miles: 0, flat: false };
    return { amount: Math.round(Math.max(y.towMin, m * y.towPerMile)), miles: m, flat: false, perMile: y.towPerMile };
  }

  // Sums up the checklist: how many good, bad, and which bad ones are big.
  function checklistSummary(checks) {
    const s = { good: 0, bad: 0, bigBad: [], smallBad: [], open: 0 };
    for (const item of CHECKLIST) {
      const v = checks && checks[item.id];
      if (v === 'good') s.good += 1;
      else if (v === 'bad') { s.bad += 1; (item.big ? s.bigBad : s.smallBad).push(item); }
      else s.open += 1;
    }
    return s;
  }

  // d: { bid, source ('Copart', 'IAA' or other), fees (blank = use the fee
  //      chart), storageDays, towMiles, tow (flat, optional), extra, resale,
  //      miles, title, damage, checks, carType, fixMode ('diy' or 'shop') }
  // settings: { target, fees, yard, costs }
  // repairs = typical cost of every Bad checklist item + any extra you type.
  // Only the price is needed. Every other field makes the answer better.
  function checkDeal(d, settings) {
    const bid = Math.max(0, num(d.bid));
    const feesTyped = d.fees != null && String(d.fees).trim() !== '';
    const feeFor = (b) => feesTyped ? Math.max(0, num(d.fees)) : auctionFees(b, d.source, settings).total;
    const auction = feesTyped ? { lines: [{ label: 'Auction fees (you typed)', amount: Math.max(0, num(d.fees)) }], total: Math.max(0, num(d.fees)) }
      : auctionFees(bid, d.source, settings);
    const storage = storageCost(d.storageDays, settings);
    const towInfo = towCost(d.tow, d.towMiles, settings);
    const tow = towInfo.amount;
    const fees = auction.total + storage.amount;
    const est = repairEstimate(d.checks, d.carType, d.fixMode, settings.costs);
    const extra = Math.max(0, num(d.extra));
    const repair = est.total + extra;
    const resale = Math.max(0, num(d.resale));
    const target = Math.max(0, num(settings.target));
    const miles = Math.max(0, num(d.miles));
    const hasResale = resale > 0;

    const cost = bid + fees + tow + repair;
    const profit = resale - cost;

    // Risk from the damage sign and the checklist.
    const dmg = damageInfo(d.damage);
    const list = checklistSummary(d.checks);
    let risk = dmg ? dmg.risk : 'green';
    if (list.bigBad.length) risk = 'red';
    else if (list.smallBad.length >= 5) risk = worse(risk, 'red');
    else if (list.smallBad.length >= 2) risk = worse(risk, 'yellow');
    const needed = target * RISK_ROOM[risk];

    // Highest bid that still leaves your target profit after every fee,
    // storage, tow and repair. Fees grow with the bid, so search for it.
    let maxBid = null;
    if (hasResale) {
      const left = (b) => resale - b - feeFor(b) - storage.amount - tow - repair;
      let lo = 0, hi = Math.ceil(resale);
      if (left(0) < target) maxBid = 0;
      else {
        while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (left(mid) >= target) lo = mid; else hi = mid - 1; }
        maxBid = lo;
      }
    }

    let verdict;
    if (hasResale) {
      if (profit <= 0) verdict = 'pass';
      else if (profit >= needed) verdict = 'good';
      else if (profit >= needed / 2) verdict = 'tight';
      else verdict = 'pass';
      // Two or more deal-breakers: pass, whatever the numbers say.
      if (list.bigBad.length >= 2) verdict = 'pass';
    } else {
      // No resale price yet: judge by the damage sign and checklist only.
      verdict = risk === 'red' ? 'pass' : risk === 'yellow' ? 'tight' : 'good';
    }

    const reasons = [];
    if (hasResale) {
      if (profit <= 0) reasons.push('You would lose money at this price.');
      else if (profit < target) reasons.push('Profit is under your ' + money(target, false) + ' target.');
    } else {
      reasons.push('Add the price you think you can sell it for to see your profit.');
    }
    for (const item of list.bigBad) reasons.push(item.bad);
    if (list.bigBad.length >= 2) reasons.push('Two or more big problems. Most flippers walk away from this one.');
    for (const item of list.smallBad) reasons.push(item.bad);
    if (dmg) reasons.push(dmg.why);
    if (hasResale && risk !== 'green' && profit > 0) {
      reasons.push('With these risks, I want ' + money(needed, false) + ' of profit room, not just ' + money(target, false) + '.');
    }
    if (d.title === 'salvage') reasons.push('Salvage title: it sells for less than a clean one, and most states need an inspection before it can be driven. Use a salvage-title price for resale.');
    if (d.title === 'rebuilt') reasons.push('Rebuilt title: it sells for less than a clean one. Use a rebuilt-title price for resale.');
    if (d.title === 'other') reasons.push('Check the title type before you bid. It changes the resale price a lot.');
    if (hasResale && tow === 0) reasons.push('Tow is $0. Add the miles to the yard or a flat tow price.');
    if (!feesTyped && auction.total === 0 && bid > 0 && d.source !== 'Copart' && d.source !== 'IAA') reasons.push('No auction fees added (private or other seller).');
    if (miles >= 150000) reasons.push('High miles (' + Math.round(miles).toLocaleString('en-US') + ') can make it harder to sell.');
    if (repair === 0 && dmg && dmg.id !== 'minor' && dmg.id !== 'hail' && list.good + list.bad === 0) {
      reasons.push('Repairs are $0 so far. Mark the damaged parts Bad on the checklist to add their cost.');
    }
    if (!hasResale && !dmg && list.good + list.bad === 0) reasons.push('Tap through the checklist to see if it looks good.');

    const margin = cost > 0 ? profit / cost : null;
    return {
      bid, fees, feesTyped, feeLines: auction.lines, auctionFees: auction.total, storage, towInfo,
      tow, repair, repairLines: est.lines, extra, resale, hasResale, cost, profit, margin,
      target, needed, risk, maxBid, verdict, reasons, list,
    };
  }

  // Search links for a part, filled in with the car. Search pages only: no
  // affiliate tags, nothing is bought in the app.
  // car: { year, make, model }
  function partLinks(part, car) {
    car = car || {};
    const carText = [car.year, car.make, car.model].map((x) => String(x || '').trim()).filter(Boolean).join(' ');
    const q = encodeURIComponent((carText + ' ' + part).trim());
    const ra = car.year && car.make && car.model
      ? 'https://www.rockauto.com/en/catalog/' + [car.make, car.year, car.model]
        .map((x) => encodeURIComponent(String(x).trim().toLowerCase()).replace(/%20/g, '+')).join(',')
      : 'https://www.rockauto.com/';
    return [
      { name: 'Amazon', url: 'https://www.amazon.com/s?k=' + q },
      { name: 'AutoZone', url: 'https://www.autozone.com/searchresult?searchText=' + q },
      { name: "O'Reilly", url: 'https://www.oreillyauto.com/search?q=' + q },
      { name: 'RockAuto', url: ra },
      { name: 'eBay (used)', url: 'https://www.ebay.com/sch/i.html?_sacat=6000&_nkw=' + q },
      { name: 'Car-Part.com (junkyards)', url: 'https://www.car-part.com/' },
    ];
  }

  // "2015 Honda Civic LX" -> { year: '2015', make: 'Honda', model: 'Civic LX' }
  function splitName(name) {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean);
    let year = '';
    if (words.length && /^(19|20)\d{2}$/.test(words[0])) year = words.shift();
    const make = words.shift() || '';
    return { year, make, model: words.join(' ') };
  }

  const api = {
    num, money, parseDate, costsTotal, buyTotal, invested, isSold, profit, daysHeld, costsByType,
    totals, carName, DAMAGE, TITLES, CHECKLIST, CAR_TYPES, RISK_ROOM, damageInfo, checklistSummary,
    FEE_DEFAULTS, YARD_DEFAULTS, feeTable, yard, auctionFees, storageCost, towCost,
    carTypeFactor, itemCost, repairEstimate, checkDeal, partLinks, splitName,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(this);
