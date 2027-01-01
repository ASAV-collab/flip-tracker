// ---------------------------------------------------------------------------
// app.js - the screens.
//   My cars     : every car, money tied up, total profit
//   Car page    : buy costs, repairs and other costs, mark sold, profit
//   Good deal?  : quick checklist + numbers before you bid
//   Settings    : target profit, fee estimate, backup
// Everything is saved in this browser only (localStorage). Nothing is sent
// anywhere.
// ---------------------------------------------------------------------------
(function () {
  'use strict';
  const C = window.Calc;
  const { num, money } = C;
  const $ = (id) => document.getElementById(id);
  const view = $('view');

  const KEY_CARS = 'fliptracker.cars';
  const KEY_SETTINGS = 'fliptracker.settings';
  const KEY_DRAFT = 'fliptracker.check';
  const KEY_PREFILL = 'fliptracker.prefill';
  const DEFAULTS = { target: 1500 };

  const SOURCES = ['Copart', 'IAA', 'Private seller', 'Dealer auction', 'Other'];
  const COST_TYPES = [
    { id: 'part', label: 'Part' },
    { id: 'labor', label: 'Labor' },
    { id: 'title', label: 'Title / registration' },
    { id: 'listing', label: 'Listing fee' },
    { id: 'other', label: 'Other' },
  ];

  // ---------- Saving ----------
  function load(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) {
      alert('This phone is out of room for Flip Tracker. Try removing a photo, then save again.');
      return false;
    }
  }

  let cars = load(KEY_CARS, []);
  if (!Array.isArray(cars)) cars = [];
  let settings = Object.assign({}, DEFAULTS, load(KEY_SETTINGS, {}));
  const saveCars = () => save(KEY_CARS, cars);

  // ---------- Small helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function niceDate(s) {
    const t = C.parseDate(s);
    return t == null ? '' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function days(n) { return n == null ? '' : n + (n === 1 ? ' day' : ' days'); }
  function findCar(id) { return cars.find((c) => c.id === id); }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  function field(label, id, value, opts) {
    opts = opts || {};
    const type = opts.type || 'text';
    const mode = opts.money ? ' inputmode="decimal"' : opts.numeric ? ' inputmode="numeric"' : '';
    return '<label class="' + (opts.cls || '') + '">' + esc(label) +
      '<input id="' + id + '" class="input' + (opts.big ? ' big' : '') + '" type="' + type + '"' + mode +
      ' value="' + esc(value == null ? '' : value) + '" placeholder="' + esc(opts.ph || '') + '" autocomplete="off"></label>';
  }
  function moneyVal(v) { return v === '' || v == null ? '' : String(v); }

  // Shrinks a photo so it fits on the phone without filling storage.
  function shrinkPhoto(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('bad image'));
        img.onload = () => {
          const max = 800;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const cv = document.createElement('canvas');
          cv.width = Math.round(img.width * scale);
          cv.height = Math.round(img.height * scale);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL('image/jpeg', 0.7));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ---------- My cars (home) ----------
  function carRow(car) {
    const inv = C.invested(car);
    const held = C.daysHeld(car);
    const thumb = car.photo ? '<img src="' + car.photo + '" alt="">' : '🚗';
    let right;
    if (C.isSold(car)) {
      const p = C.profit(car);
      right = '<div class="car-amt ' + (p >= 0 ? 'good-text' : 'bad-text') + '">' + money(p, false) +
        '<span class="small">' + (p >= 0 ? 'profit' : 'loss') + '</span></div>';
    } else {
      right = '<div class="car-amt">' + money(inv, false) + '<span class="small muted">in it</span></div>';
    }
    const sub = C.isSold(car)
      ? 'Sold for ' + money(num(car.sold.price), false) + (held != null ? ' · ' + days(held) : '')
      : (car.source ? esc(car.source) + ' · ' : '') + (held != null ? days(held) + ' so far' : 'No buy date');
    return '<li><a class="car-row" href="#/car/' + esc(car.id) + '"><div class="thumb">' + thumb + '</div>' +
      '<div class="car-main"><div class="car-name">' + esc(C.carName(car)) + '</div><div class="muted small">' + sub + '</div></div>' +
      right + '</a></li>';
  }

  function renderHome() {
    const t = C.totals(cars);
    const open = cars.filter((c) => !C.isSold(c)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const sold = cars.filter((c) => C.isSold(c)).sort((a, b) => (C.parseDate(b.sold.date) || 0) - (C.parseDate(a.sold.date) || 0));
    const profitCls = t.sold ? (t.profit >= 0 ? 'good' : 'bad') : '';
    view.innerHTML =
      '<div class="totals">' +
        '<div class="tot"><div class="tot-label">Money tied up</div><div class="tot-num" id="h-tied">' + money(t.tiedUp, false) + '</div>' +
          '<div class="muted small">' + t.inProgress + (t.inProgress === 1 ? ' car' : ' cars') + ' in progress</div></div>' +
        '<div class="tot ' + profitCls + '"><div class="tot-label">Total profit</div><div class="tot-num" id="h-profit">' + money(t.profit, false) + '</div>' +
          '<div class="muted small">' + t.sold + (t.sold === 1 ? ' car' : ' cars') + ' sold</div></div>' +
      '</div>' +
      '<a class="btn primary wide" href="#/add" id="btn-add">+ Add a car I bought</a>' +
      '<section class="card mt"><h3>In progress</h3>' +
        (open.length ? '<ul class="list" id="list-open">' + open.map(carRow).join('') + '</ul>'
          : '<p class="empty-note">No cars yet. Tap <b>Add a car I bought</b>, or check one first on <b>Good deal?</b></p>') +
      '</section>' +
      '<section class="card"><h3>Sold</h3>' +
        (sold.length ? '<ul class="list" id="list-sold">' + sold.map(carRow).join('') + '</ul>'
          : '<p class="empty-note">Cars you mark sold show up here with their profit.</p>') +
      '</section>';
  }

  // ---------- Add / edit a car ----------
  function renderCarForm(car) {
    const editing = !!car;
    let c = car;
    if (!c) {
      const pre = load(KEY_PREFILL, null);
      c = Object.assign({ source: 'Copart', boughtDate: today() }, pre || {});
    }
    let photo = c.photo || '';
    view.innerHTML =
      '<section class="card"><h3>' + (editing ? 'Edit car' : 'Add a car I bought') + '</h3>' +
      '<div class="grid3">' +
        field('Year', 'f-year', c.year, { numeric: true, ph: '2015' }) +
        field('Make', 'f-make', c.make, { ph: 'Honda' }) +
        field('Model', 'f-model', c.model, { ph: 'Civic', cls: 'wide3' }) +
      '</div>' +
      '<div class="grid2 mt">' +
        '<label>Where you bought it<select id="f-source" class="input">' +
          SOURCES.map((s) => '<option' + (s === c.source ? ' selected' : '') + '>' + esc(s) + '</option>').join('') +
        '</select></label>' +
        field('Date bought', 'f-date', c.boughtDate, { type: 'date' }) +
        field('VIN or lot number (optional)', 'f-vin', c.vin, { cls: 'span2', ph: 'Lot # or VIN' }) +
      '</div>' +
      '<h4>What you paid</h4>' +
      '<div class="grid2">' +
        field('Price paid ($)', 'f-price', moneyVal(c.price), { money: true, big: true, ph: '0', cls: 'span2' }) +
        field('Auction / buyer fees ($)', 'f-fees', moneyVal(c.fees), { money: true, ph: '0' }) +
        field('Tow ($)', 'f-tow', moneyVal(c.tow), { money: true, ph: '0' }) +
      '</div>' +
      '<h4>Photo (optional)</h4>' +
      '<div class="row"><img id="f-photo-img" class="photo" alt="" ' + (photo ? 'src="' + photo + '"' : 'hidden') + '></div>' +
      '<div class="row"><label class="btn">📷 ' + (photo ? 'Change photo' : 'Add photo') +
        '<input id="f-photo" type="file" accept="image/*" hidden></label>' +
        '<button id="f-photo-del" class="btn danger small"' + (photo ? '' : ' hidden') + '>Remove photo</button></div>' +
      (c.note ? '<p class="muted small mt">' + esc(c.note) + '</p>' : '') +
      '<div class="row mt"><button id="f-save" class="btn primary wide">Save car</button></div>' +
      '<div class="row mt"><a class="btn" href="' + (editing ? '#/car/' + esc(c.id) : '#/') + '">Cancel</a></div>' +
      '</section>';

    $('f-photo').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        photo = await shrinkPhoto(file);
        $('f-photo-img').src = photo; $('f-photo-img').hidden = false; $('f-photo-del').hidden = false;
      } catch (err) { alert('That photo could not be opened. Try another one.'); }
    });
    $('f-photo-del').addEventListener('click', () => {
      photo = ''; $('f-photo-img').hidden = true; $('f-photo-img').removeAttribute('src'); $('f-photo-del').hidden = true;
    });
    $('f-save').addEventListener('click', () => {
      const data = {
        year: $('f-year').value.trim(), make: $('f-make').value.trim(), model: $('f-model').value.trim(),
        source: $('f-source').value, boughtDate: $('f-date').value, vin: $('f-vin').value.trim(),
        price: $('f-price').value.trim() === '' ? '' : Math.max(0, num($('f-price').value)),
        fees: $('f-fees').value.trim() === '' ? '' : Math.max(0, num($('f-fees').value)),
        tow: $('f-tow').value.trim() === '' ? '' : Math.max(0, num($('f-tow').value)),
        photo,
      };
      if (!data.make && !data.model && !data.year) { alert('Add at least the make or model.'); return; }
      let target;
      if (editing) { target = findCar(car.id); Object.assign(target, data); }
      else {
        target = Object.assign({ id: uid(), costs: [], sold: null, createdAt: Date.now() }, data);
        if (c.note) target.note = c.note;
        if (c.estRepair) target.estRepair = c.estRepair;
        if (c.estResale) target.estResale = c.estResale;
        if (Array.isArray(c.planned) && c.planned.length) target.planned = c.planned;
        cars.push(target);
      }
      if (!saveCars()) { if (!editing) cars.pop(); return; }
      try { localStorage.removeItem(KEY_PREFILL); } catch (e) { /* ignore */ }
      go('#/car/' + target.id);
    });
  }

  // ---------- One car ----------
  function renderCar(car) {
    const inv = C.invested(car);
    const held = C.daysHeld(car);
    const sold = C.isSold(car);
    const p = C.profit(car);
    const byType = C.costsByType(car);
    const where = [car.source, car.vin ? 'Lot/VIN ' + car.vin : '', car.boughtDate ? 'Bought ' + niceDate(car.boughtDate) : '']
      .filter(Boolean).map(esc).join(' · ');

    let result;
    if (sold) {
      result = '<div id="c-result" class="result ' + (p >= 0 ? 'good' : 'bad') + '">' +
        '<div class="result-verdict">' + (p >= 0 ? 'PROFIT' : 'LOSS') + '</div>' +
        '<div class="result-num" id="c-profit">' + money(p, false) + '</div>' +
        '<div class="result-detail">Sold for ' + money(num(car.sold.price), false) + ' · invested ' + money(inv, false) +
        (held != null ? ' · ' + days(held) : '') + '</div></div>';
    } else {
      let est = '';
      if (car.estResale) {
        const ep = num(car.estResale) - inv;
        est = '<div class="result-detail">If it sells for ' + money(num(car.estResale), false) + ' (your guess): <b class="' +
          (ep >= 0 ? 'good-text' : 'bad-text') + '">' + money(ep, false) + '</b></div>';
      }
      result = '<div id="c-result" class="result empty">' +
        '<div class="result-verdict">NOT SOLD YET</div>' +
        '<div class="result-label">Total invested</div>' +
        '<div class="result-num" id="c-invested" style="color:var(--text)">' + money(inv, false) + '</div>' +
        '<div class="result-detail">' + (held != null ? days(held) + ' held so far' : '') + '</div>' + est + '</div>';
    }

    const lines = [
      ['Price paid', num(car.price)], ['Auction / buyer fees', num(car.fees)], ['Tow', num(car.tow)],
    ].concat(COST_TYPES.filter((t) => byType[t.id]).map((t) => [t.id === 'part' ? 'Parts' : t.label, byType[t.id]]));

    const costs = (car.costs || []).slice().sort((a, b) => (b.t || 0) - (a.t || 0));
    const linkRow = (part) => '<div class="shop-links">' + C.partLinks(part, car).map((k) =>
      '<a href="' + esc(k.url) + '" target="_blank" rel="noopener noreferrer">' + esc(k.name) + '</a>').join('') + '</div>';
    const planned = (car.planned || []).filter((x) => !x.done);
    const typeLabel = (id) => (COST_TYPES.find((t) => t.id === id) || { label: 'Other' }).label;

    view.innerHTML =
      '<section class="card">' +
        (car.photo ? '<img class="photo" src="' + car.photo + '" alt="">' : '') +
        '<h2>' + esc(C.carName(car)) + '</h2><div class="muted small">' + where + '</div>' +
        result +
        '<ul class="lines">' + lines.map((l) => '<li><span>' + esc(l[0]) + '</span><span>' + money(l[1]) + '</span></li>').join('') +
        '<li class="total"><span>Total invested</span><span>' + money(inv) + '</span></li></ul>' +
        (car.note ? '<p class="muted small mt">' + esc(car.note) + '</p>' : '') +
        '<div class="row mt"><a class="btn small" href="#/edit/' + esc(car.id) + '">✎ Edit car</a></div>' +
      '</section>' +

      (planned.length
        ? '<section class="card" id="planned"><h3>Parts to get</h3><p class="muted small">From your Good deal check. Typical prices, not quotes. Tap Log it when you buy one.</p>' +
          planned.map((x) => '<div class="rep-line"><div class="rep-top"><b>' + esc(x.label) + '</b><span>about ' + money(num(x.amount), false) + '</span></div>' +
            (x.part ? linkRow(x.part) : '') +
            '<div class="row"><button class="btn small" data-log="' + esc(x.id) + '">+ Log it</button>' +
            '<button class="btn small" data-skip="' + esc(x.id) + '">Not needed</button></div></div>').join('') +
          '</section>'
        : '') +
      '<section class="card" id="costs-card"><h3>Repairs and other costs</h3>' +
        '<div class="grid2">' +
          '<label>Kind<select id="k-type" class="input">' + COST_TYPES.map((t) => '<option value="' + t.id + '">' + esc(t.label) + '</option>').join('') + '</select></label>' +
          field('Amount ($)', 'k-amt', '', { money: true, ph: '0' }) +
          field('What was it? (optional)', 'k-what', '', { cls: 'span2', ph: 'Headlight, bumper, shop labor...' }) +
        '</div>' +
        '<div class="row mt"><button id="k-add" class="btn primary wide">+ Add cost</button></div>' +
        (costs.length
          ? '<div class="mt" id="cost-list">' + costs.map((k) =>
              '<div class="cost-row"><div class="cost-main"><b>' + esc(k.label || typeLabel(k.type)) + '</b>' +
              '<div class="muted small">' + esc(typeLabel(k.type)) + (k.date ? ' · ' + esc(niceDate(k.date)) : '') + '</div>' +
              (k.type === 'part' && k.label ? linkRow(k.label) : '') + '</div>' +
              '<div class="cost-amt">' + money(num(k.amount)) + '</div>' +
              '<button class="x" data-del="' + esc(k.id) + '" aria-label="Delete cost">✕</button></div>').join('') + '</div>'
          : '<p class="empty-note mt">No repair costs yet. Add parts and labor as you go.</p>') +
        (car.estRepair ? '<p class="muted small">Your repair guess before buying: ' + money(num(car.estRepair), false) +
          '. Logged so far: ' + money(C.costsTotal(car), false) + '.</p>' : '') +
      '</section>' +

      '<section class="card"><h3>' + (sold ? 'Sold' : 'Mark it sold') + '</h3>' +
        (sold
          ? '<p>Sold for <b>' + money(num(car.sold.price)) + '</b>' + (car.sold.date ? ' on ' + esc(niceDate(car.sold.date)) : '') + '.</p>' +
            '<button id="s-undo" class="btn">Undo sold</button>'
          : '<div class="grid2">' + field('Sale price ($)', 's-price', '', { money: true, big: true, ph: '0' }) +
            field('Date sold', 's-date', today(), { type: 'date' }) + '</div>' +
            '<div class="row mt"><button id="s-save" class="btn go wide">Mark sold</button></div>') +
      '</section>' +

      '<div class="row"><button id="c-del" class="btn danger">Delete this car</button></div>';

    // Add a cost
    let logging = null;
    const addCost = () => {
      const amt = num($('k-amt').value);
      if (amt <= 0) { $('k-amt').focus(); return; }
      car.costs = car.costs || [];
      car.costs.push({ id: uid(), type: $('k-type').value, label: $('k-what').value.trim(), amount: amt, date: today(), t: Date.now() });
      const p = logging && (car.planned || []).find((y) => y.id === logging);
      if (p) p.done = true;
      if (saveCars()) render(); else { car.costs.pop(); if (p) p.done = false; }
    };
    $('k-add').addEventListener('click', addCost);
    $('k-amt').addEventListener('keydown', (e) => { if (e.key === 'Enter') addCost(); });
    $('k-what').addEventListener('keydown', (e) => { if (e.key === 'Enter') addCost(); });
    view.querySelectorAll('[data-log]').forEach((b) => b.addEventListener('click', () => {
      const x = car.planned.find((y) => y.id === b.dataset.log);
      if (!x) return;
      $('k-type').value = 'part';
      $('k-what').value = x.label;
      $('k-amt').value = '';
      $('k-amt').placeholder = 'about ' + Math.round(num(x.amount));
      logging = x.id;
      $('costs-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => { const el = $('k-amt'); if (el) el.focus(); }, 300);
    }));
    view.querySelectorAll('[data-skip]').forEach((b) => b.addEventListener('click', () => {
      const x = car.planned.find((y) => y.id === b.dataset.skip);
      if (x) { x.done = true; saveCars(); render(); }
    }));
    view.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      const k = car.costs.find((x) => x.id === b.dataset.del);
      if (k && confirm('Delete this cost (' + money(num(k.amount)) + ')?')) {
        car.costs = car.costs.filter((x) => x.id !== k.id); saveCars(); render();
      }
    }));

    // Sold
    if (sold) {
      $('s-undo').addEventListener('click', () => {
        if (confirm('Move this car back to in progress?')) { car.sold = null; saveCars(); render(); }
      });
    } else {
      $('s-save').addEventListener('click', () => {
        const raw = $('s-price').value.trim();
        if (raw === '') { $('s-price').focus(); return; }
        car.sold = { price: Math.max(0, num(raw)), date: $('s-date').value || today() };
        saveCars(); render(); window.scrollTo(0, 0);
      });
    }

    $('c-del').addEventListener('click', () => {
      if (confirm('Delete ' + C.carName(car) + ' and all its costs? This cannot be undone.')) {
        cars = cars.filter((x) => x.id !== car.id); saveCars(); go('#/');
      }
    });
  }

  // ---------- Good deal? ----------
  const VERDICT_TEXT = { good: 'GOOD DEAL', tight: 'TIGHT', pass: 'PASS' };
  const VERDICT_CLS = { good: 'good', tight: 'warn', pass: 'bad' };
  const RISK_WORD = { green: 'Easier', yellow: 'Check it', red: 'Risky' };

  function blankDraft() { return { name: '', bid: '', checks: {}, damage: '', title: '', miles: '', fees: '', tow: '', towMiles: '', storageDays: '', extra: '', resale: '', source: 'Copart', lot: '', carType: 'mid', fixMode: 'diy' }; }

  function renderCheck() {
    let d = Object.assign(blankDraft(), load(KEY_DRAFT, {}));
    if (!d.checks || typeof d.checks !== 'object') d.checks = {};
    const moreOpen = !!(d.title || d.miles || d.fees || d.extra || d.resale || d.lot);
    if (!['Copart', 'IAA', 'Other'].includes(d.source)) d.source = 'Other';

    view.innerHTML =
      '<section class="card"><h3>Good deal? Check it before you bid</h3>' +
      '<div class="grid2">' +
        field('Car', 'd-name', d.name, { cls: 'span2', ph: '2015 Honda Civic' }) +
        field('Price / your max bid ($)', 'd-bid', d.bid, { money: true, big: true, ph: '0', cls: 'span2' }) +
      '</div>' +
      '<h4>Where</h4><div class="chips" id="d-src">' + [['Copart', 'Copart'], ['IAA', 'IAA'], ['Other', 'Private / other']].map((x) =>
        '<button class="chip' + (d.source === x[0] ? ' on' : '') + '" data-src="' + x[0] + '">' + esc(x[1]) + '</button>').join('') + '</div>' +

      '<h4>Car size</h4><div class="chips" id="d-type">' + C.CAR_TYPES.map((x) =>
        '<button class="chip' + (d.carType === x.id ? ' on' : '') + '" data-type="' + x.id + '">' + esc(x.label) + '</button>').join('') + '</div>' +
      '<h4>Who does the repairs?</h4><div class="chips" id="d-mode">' +
        '<button class="chip' + (d.fixMode !== 'shop' ? ' on' : '') + '" data-mode="diy">We do (parts only)</button>' +
        '<button class="chip' + (d.fixMode === 'shop' ? ' on' : '') + '" data-mode="shop">A shop</button></div>' +
      '<h4>Quick checklist <span class="check-count" id="d-count"></span></h4>' +
      '<div id="d-checks">' + C.CHECKLIST.map((it) =>
        '<div class="check-item"><div class="check-label">' + esc(it.label) + '<span class="small" data-cost="' + it.id + '"></span></div>' +
        '<button class="gb good' + (d.checks[it.id] === 'good' ? ' on' : '') + '" data-check="' + it.id + '" data-val="good" aria-label="' + esc(it.label) + ' good">✓ Good</button>' +
        '<button class="gb bad' + (d.checks[it.id] === 'bad' ? ' on' : '') + '" data-check="' + it.id + '" data-val="bad" aria-label="' + esc(it.label) + ' bad">✗ Bad</button></div>'
      ).join('') + '</div>' +
      '<p class="muted small">Tap Good or Bad. Tap again to clear. Skip what you can\'t see. Each Bad adds a typical repair cost (a rough average, not a quote). Change the prices in ⚙ Settings.</p>' +

      '<h4>Main damage</h4>' +
      '<div class="chips" id="d-damage">' + C.DAMAGE.map((x) =>
        '<button class="chip ' + x.risk + (d.damage === x.id ? ' on' : '') + '" data-damage="' + x.id + '">' +
        '<span class="dot ' + x.risk + '"></span>' + esc(x.label) + '</button>').join('') + '</div>' +
      '<div class="legend"><span><span class="dot green"></span>Easier flip</span><span><span class="dot yellow"></span>Check it</span><span><span class="dot red"></span>Risky</span></div>' +

      '<h4>Fees, storage and tow</h4>' +
      '<div class="grid2">' +
        field('Days until pickup', 'd-storageDays', d.storageDays, { numeric: true, ph: '0' }) +
        field('Tow miles to you', 'd-towMiles', d.towMiles, { numeric: true, ph: '0' }) +
        field('Or flat tow price ($)', 'd-tow', d.tow, { money: true, ph: 'optional', cls: 'span2' }) +
      '</div>' +
      '<details class="more" id="d-feebox"><summary id="d-feebox-title"></summary><div id="d-fee-editor"></div></details>' +
      '<details class="more" id="d-more"' + (moreOpen ? ' open' : '') + '><summary>More numbers (optional, better answer)</summary>' +
        '<div class="grid2">' +
          field('Price you can sell it for ($)', 'd-resale', d.resale, { money: true, ph: '0', cls: 'span2' }) +
          field('Extra repairs not on the list ($)', 'd-extra', d.extra, { money: true, ph: '0' }) +
          field('Exact auction fees, if you know them ($)', 'd-fees', d.fees, { money: true, ph: 'leave blank to use the chart', cls: 'span2' }) +
          field('Miles', 'd-miles', d.miles, { numeric: true, ph: '0' }) +
        '</div>' +
        '<p class="muted small" id="d-fee-note"></p>' +
        '<h4>Title</h4><div class="chips" id="d-title">' + C.TITLES.map((x) =>
          '<button class="chip' + (d.title === x.id ? ' on' : '') + '" data-title="' + x.id + '">' + esc(x.label) + '</button>').join('') + '</div>' +
        '<div class="grid2 mt">' +
          field('Lot number', 'd-lot', d.lot, { ph: 'optional', cls: 'span2' }) +
        '</div>' +
      '</details>' +

      '<div id="d-result" class="result empty"></div>' +
      '<div class="row"><button id="d-bought" class="btn go wide">I bought it: track this car</button></div>' +
      '<div class="row mt"><button id="d-clear" class="btn">Start a new check</button></div>' +
      '</section>' +
      '<div id="verdict-bar" class="verdict-bar" hidden></div>';

    const ids = ['name', 'bid', 'resale', 'extra', 'tow', 'towMiles', 'storageDays', 'fees', 'miles', 'lot'];
    const keep = () => save(KEY_DRAFT, d);

    function show() {
      const r = C.checkDeal(d, settings);
      const ready = num(d.bid) > 0 || r.list.good + r.list.bad > 0 || !!d.damage;
      const box = $('d-result');
      const bar = $('verdict-bar');
      $('d-count').textContent = r.list.good + r.list.bad ? '(' + r.list.good + ' good, ' + r.list.bad + ' bad)' : '';
      const f = C.carTypeFactor(d.carType);
      C.CHECKLIST.forEach((it) => {
        const el = view.querySelector('[data-cost="' + it.id + '"]');
        const c = Math.round(C.itemCost(it, d.fixMode, settings.costs) * (it.scale ? f : 1));
        el.textContent = (it.big ? 'Big one · ' : '') + (c ? 'about ' + money(c, false) + ' if bad' : 'no repair cost, but check it');
      });
      $('d-fee-note').textContent = d.fees.trim() === ''
        ? (r.auctionFees ? 'Using the ' + d.source + ' fee chart: ' + money(r.auctionFees, false) + ' at this bid.' : '')
        : 'Using the auction fees you typed instead of the chart.';
      if (!ready) {
        box.className = 'result empty';
        box.innerHTML = '<div class="result-verdict">Type the price</div><div class="muted">Then tap through the checklist and pick the damage.</div>';
        bar.hidden = true;
        return;
      }
      const cls = VERDICT_CLS[r.verdict];
      const dmg = C.damageInfo(d.damage);
      let html = '<div class="result-verdict" id="d-verdict">' + VERDICT_TEXT[r.verdict] + '</div>';
      if (dmg) html += '<div><span class="badge ' + dmg.risk + '"><span class="dot ' + dmg.risk + '"></span>' + esc(dmg.label) + ' damage: ' + RISK_WORD[dmg.risk] + '</span></div>';
      const feeRows = r.feeLines.map((l) => [l.label, l.amount]);
      if (r.storage.paidDays) feeRows.push(['Storage (' + r.storage.paidDays + ' days × ' + money(r.storage.perDay, false) + ')', r.storage.amount]);
      if (r.tow) feeRows.push([r.towInfo.flat ? 'Tow' : 'Tow (' + r.towInfo.miles + ' mi)', r.tow]);
      const feeHtml = feeRows.length
        ? '<div class="repairs"><div class="repairs-head"><span>Fees and tow (typical, check the listing)</span><b id="d-feetotal">' + money(r.fees + r.tow) + '</b></div>' +
          feeRows.map((x) => '<div class="rep-line"><div class="rep-top"><span>' + esc(x[0]) + '</span><span>' + money(x[1]) + '</span></div></div>').join('') + '</div>'
        : '';
      const carForLinks = C.splitName(d.name);
      const repairHtml = r.repairLines.length || r.extra
        ? '<div class="repairs"><div class="repairs-head"><span>Repairs (typical ' + (d.fixMode === 'shop' ? 'shop price' : 'parts only') + ')</span><b id="d-repairs">' + money(r.repair, false) + '</b></div>' +
          r.repairLines.map((l) => '<div class="rep-line"><div class="rep-top"><span>' + esc(l.label) + '</span><span>' + money(l.amount, false) + '</span></div>' +
            (l.part ? '<div class="shop-links">' + C.partLinks(l.part, carForLinks).map((k) =>
              '<a href="' + esc(k.url) + '" target="_blank" rel="noopener noreferrer">' + esc(k.name) + '</a>').join('') + '</div>' : '') + '</div>').join('') +
          (r.extra ? '<div class="rep-line"><div class="rep-top"><span>Extra repairs you added</span><span>' + money(r.extra, false) + '</span></div></div>' : '') +
          '<div class="muted small">Typical estimates, not exact quotes. ' + (carForLinks.make ? 'Links search for your ' + esc(C.carName(carForLinks)) + '.' : 'Type the car above so the links search for your exact car.') + '</div></div>'
        : '';
      if (r.hasResale) {
        html += '<div class="result-label mt">Estimated profit</div><div class="result-num" id="d-profit">' + money(r.profit, false) + '</div>' +
          '<div class="result-detail">Sell ' + money(r.resale, false) + ' − bid ' + money(r.bid, false) + ' − fees ' + money(r.fees, false) +
          ' − tow ' + money(r.tow, false) + ' − repairs ' + money(r.repair, false) + '</div>' +
          '<div class="maxbid" id="d-maxbid">Highest bid for ' + money(r.target, false) + ' profit: <b>' + money(r.maxBid, false) + '</b>' +
          '<div class="small">after fees, storage, tow and repairs</div></div>';
      } else {
        html += '<div class="result-detail">Checklist: ' + r.list.good + ' good, ' + r.list.bad + ' bad</div>';
        if (num(d.bid) > 0) html += '<div class="maxbid">You\'d be in it for about <b>' + money(r.cost, false) + '</b> (bid + fees + tow + repairs)</div>';
      }
      if (r.reasons.length) html += '<ul class="reasons">' + r.reasons.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>';
      html += feeHtml + repairHtml;
      box.className = 'result ' + cls;
      box.innerHTML = html;
      bar.className = 'verdict-bar ' + cls;
      bar.hidden = false;
      bar.innerHTML = '<span>' + VERDICT_TEXT[r.verdict] + '</span><span>' + (r.hasResale ? money(r.profit, false) + ' profit' : 'See why ↓') + '</span>';
    }

    ids.forEach((k) => $('d-' + k).addEventListener('input', (e) => { d[k] = e.target.value; keep(); show(); }));
    view.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => {
      d.source = b.dataset.src;
      view.querySelectorAll('[data-src]').forEach((x) => x.classList.toggle('on', x.dataset.src === d.source));
      keep(); drawFeeEditor(); show();
    }));

    // The fee chart in use, right on this page, so you can see and change it.
    function drawFeeEditor() {
      const t = C.feeTable(d.source, settings);
      const y = C.yard(settings);
      $('d-feebox-title').textContent = (t ? t.label + ' fees' : 'Storage and tow rates') + ' the app is using (tap to see or change)';
      const inp = (attrs, v) => '<input class="input" inputmode="decimal" ' + attrs + ' value="' + esc(v) + '">';
      let h = '<p class="muted small">Typical fees, not the auction\'s exact chart. Copart and IAA change their fees, and they differ by member type and title, so check the fees on the listing and type your own numbers here.</p>';
      if (t) {
        h += '<div class="fee-table"><span class="hd">Bid up to</span><span class="hd">Buyer fee ($)</span><span class="hd">Online fee ($)</span>';
        t.tiers.forEach((row, i) => {
          h += '<span>' + money(Math.ceil(row[0]), false) + '</span>' +
            inp('data-tier="' + i + '" data-col="1"', row[1]) + inp('data-tier="' + i + '" data-col="2"', row[2]);
        });
        h += '<span>Over ' + money(Math.ceil(t.tiers[t.tiers.length - 1][0]), false) + ' (% of bid)</span>' +
          inp('data-flat="topPct"', t.topPct) + inp('data-flat="topOnline"', t.topOnline) + '</div>';
        h += '<div class="grid3 mt">' +
          '<label>' + (t.key === 'iaa' ? 'Service' : 'Gate') + ' fee ($)' + inp('data-flat="gate"', t.gate) + '</label>' +
          '<label>Environmental ($)' + inp('data-flat="env"', t.env) + '</label>' +
          '<label class="wide3">Title / doc ($)' + inp('data-flat="title"', t.title) + '</label></div>';
      } else {
        h += '<p class="muted small">Private or other seller: no auction fees are added.</p>';
      }
      h += '<div class="grid2 mt">' +
        '<label>Free storage days' + inp('data-yard="freeDays"', y.freeDays) + '</label>' +
        '<label>Storage per day after ($)' + inp('data-yard="storagePerDay"', y.storagePerDay) + '</label>' +
        '<label>Tow per mile ($)' + inp('data-yard="towPerMile"', y.towPerMile) + '</label>' +
        '<label>Tow minimum ($)' + inp('data-yard="towMin"', y.towMin) + '</label></div>' +
        '<div class="row mt"><button id="d-fee-reset" class="btn small">Use typical fees again</button></div>';
      $('d-fee-editor').innerHTML = h;
      const ed = $('d-fee-editor');
      const mine = () => {
        settings.fees = settings.fees || {};
        settings.fees[t.key] = settings.fees[t.key] || {};
        return settings.fees[t.key];
      };
      ed.querySelectorAll('[data-tier]').forEach((el) => el.addEventListener('input', () => {
        const m = mine();
        m.tiers = m.tiers || [];
        const i = +el.dataset.tier, j = +el.dataset.col;
        m.tiers[i] = m.tiers[i] || [null, null, null];
        m.tiers[i][j] = el.value.trim() === '' ? null : Math.max(0, num(el.value));
        save(KEY_SETTINGS, settings); show();
      }));
      ed.querySelectorAll('[data-flat]').forEach((el) => el.addEventListener('input', () => {
        const m = mine();
        if (el.value.trim() === '') delete m[el.dataset.flat]; else m[el.dataset.flat] = Math.max(0, num(el.value));
        save(KEY_SETTINGS, settings); show();
      }));
      ed.querySelectorAll('[data-yard]').forEach((el) => el.addEventListener('input', () => {
        settings.yard = settings.yard || {};
        if (el.value.trim() === '') delete settings.yard[el.dataset.yard]; else settings.yard[el.dataset.yard] = Math.max(0, num(el.value));
        save(KEY_SETTINGS, settings); show();
      }));
      $('d-fee-reset').addEventListener('click', () => {
        if (!confirm('Go back to the typical ' + (t ? t.label + ' fees and ' : '') + 'storage and tow rates?')) return;
        if (t && settings.fees) delete settings.fees[t.key];
        settings.yard = {};
        save(KEY_SETTINGS, settings); drawFeeEditor(); show();
      });
    }
    drawFeeEditor();
    view.querySelectorAll('[data-check]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.check, v = b.dataset.val;
      d.checks[k] = d.checks[k] === v ? undefined : v;
      if (!d.checks[k]) delete d.checks[k];
      view.querySelectorAll('[data-check="' + k + '"]').forEach((x) => x.classList.toggle('on', d.checks[k] === x.dataset.val));
      keep(); show();
    }));
    view.querySelectorAll('[data-damage]').forEach((b) => b.addEventListener('click', () => {
      d.damage = d.damage === b.dataset.damage ? '' : b.dataset.damage;
      view.querySelectorAll('[data-damage]').forEach((x) => x.classList.toggle('on', x.dataset.damage === d.damage));
      keep(); show();
    }));
    view.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => {
      d.carType = b.dataset.type;
      view.querySelectorAll('[data-type]').forEach((x) => x.classList.toggle('on', x.dataset.type === d.carType));
      keep(); show();
    }));
    view.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      d.fixMode = b.dataset.mode;
      view.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x.dataset.mode === d.fixMode));
      keep(); show();
    }));
    view.querySelectorAll('[data-title]').forEach((b) => b.addEventListener('click', () => {
      d.title = d.title === b.dataset.title ? '' : b.dataset.title;
      view.querySelectorAll('[data-title]').forEach((x) => x.classList.toggle('on', x.dataset.title === d.title));
      keep(); show();
    }));
    $('verdict-bar').addEventListener('click', () => $('d-result').scrollIntoView({ behavior: 'smooth', block: 'center' }));
    $('d-clear').addEventListener('click', () => {
      if (confirm('Clear this check and start a new one?')) { save(KEY_DRAFT, blankDraft()); render(); window.scrollTo(0, 0); }
    });
    $('d-bought').addEventListener('click', () => {
      const r = C.checkDeal(d, settings);
      const { year, make, model } = C.splitName(d.name);
      const bad = C.CHECKLIST.filter((it) => d.checks[it.id] === 'bad').map((it) => it.label);
      const dmg = C.damageInfo(d.damage);
      const noteBits = [];
      if (dmg) noteBits.push(dmg.label + ' damage');
      if (d.title) noteBits.push((C.TITLES.find((t) => t.id === d.title) || {}).label + ' title');
      if (num(d.miles)) noteBits.push(Math.round(num(d.miles)).toLocaleString('en-US') + ' miles');
      if (bad.length) noteBits.push('Checklist bad: ' + bad.join(', '));
      save(KEY_PREFILL, {
        year, make, model, source: d.source === 'Other' ? 'Private seller' : d.source, vin: d.lot, boughtDate: today(),
        price: num(d.bid) || '', fees: num(d.bid) ? Math.round(r.fees) : '', tow: r.tow || '',
        estRepair: r.repair || '', estResale: num(d.resale) || '',
        planned: r.repairLines.map((l) => ({ id: l.id, label: l.label, part: l.part, amount: l.amount })),
        note: noteBits.length ? 'From your check: ' + noteBits.join(' · ') + '.' : '',
      });
      go('#/add');
    });
    show();
  }

  // ---------- Settings ----------
  function renderSettings() {
    view.innerHTML =
      '<section class="card"><h3>Good deal? settings</h3>' +
      '<div class="grid2">' +
        field('Profit you want per car ($)', 'g-target', settings.target, { money: true, cls: 'span2' }) +
      '</div>' +
      '<p class="muted small">Copart and IAA fees, storage and tow rates are on the Good deal? page, under Fees, storage and tow, where you can see and change them.</p>' +
      '<p class="muted small">Risky damage or big problems on the checklist need more room: up to 1.5 times your profit target before it says Good deal.</p>' +
      '</section>' +
      '<section class="card"><h3>Repair prices</h3>' +
      '<p class="muted small">Typical costs for a midsize car, used when you mark a checklist item Bad. They are rough averages, not quotes. SUVs/trucks cost about 1.25 times more, luxury cars about 1.6 times. Type your own prices as you learn them. Leave a box blank to use the typical price.</p>' +
      '<div class="cost-table"><span class="hd">Part</span><span class="hd">We do ($)</span><span class="hd">Shop ($)</span>' +
      C.CHECKLIST.filter((it) => it.diy || it.shop).map((it) => {
        const mine = (settings.costs || {})[it.id] || {};
        return '<span>' + esc(it.label) + '</span>' +
          '<input class="input" inputmode="decimal" data-cost-id="' + it.id + '" data-cost-key="diy" placeholder="' + it.diy + '" value="' + esc(mine.diy == null ? '' : mine.diy) + '">' +
          '<input class="input" inputmode="decimal" data-cost-id="' + it.id + '" data-cost-key="shop" placeholder="' + it.shop + '" value="' + esc(mine.shop == null ? '' : mine.shop) + '">';
      }).join('') + '</div>' +
      '<div class="row mt"><button id="g-cost-reset" class="btn small">Use typical prices again</button></div>' +
      '</section>' +
      '<section class="card"><h3>Back up your cars</h3>' +
      '<p class="muted small">Your cars are saved on this phone only. Save a backup file now and then, so you don\'t lose them if the phone is lost or the browser is cleared.</p>' +
      '<div class="row"><button id="g-export" class="btn">⬇ Save backup file</button>' +
      '<label class="btn">⬆ Restore from file<input id="g-import" type="file" accept="application/json,.json" hidden></label></div>' +
      '</section>' +
      '<section class="card"><h3>Start over</h3><button id="g-wipe" class="btn danger">Delete all cars</button></section>' +
      '<div class="row"><a class="btn primary wide" href="#/">Done</a></div>';

    const bind = (id, key) => $(id).addEventListener('input', (e) => {
      const raw = e.target.value.trim();
      settings[key] = raw === '' ? DEFAULTS[key] : Math.max(0, num(raw));
      save(KEY_SETTINGS, settings);
    });
    bind('g-target', 'target');
    view.querySelectorAll('[data-cost-id]').forEach((inp) => inp.addEventListener('input', () => {
      const id = inp.dataset.costId, key = inp.dataset.costKey;
      settings.costs = settings.costs || {};
      const row = Object.assign({}, settings.costs[id]);
      const raw = inp.value.trim();
      if (raw === '') delete row[key]; else row[key] = Math.max(0, num(raw));
      if (Object.keys(row).length) settings.costs[id] = row; else delete settings.costs[id];
      save(KEY_SETTINGS, settings);
    }));
    $('g-cost-reset').addEventListener('click', () => {
      if (confirm('Go back to the typical repair prices?')) { settings.costs = {}; save(KEY_SETTINGS, settings); render(); }
    });

    $('g-export').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ app: 'flip-tracker', version: 1, saved: new Date().toISOString(), cars, settings }, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'flip-tracker-backup-' + today() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $('g-import').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (!data || !Array.isArray(data.cars)) throw new Error('not a backup');
          if (!confirm('Replace the ' + cars.length + ' cars on this phone with the ' + data.cars.length + ' cars in the backup?')) return;
          const before = cars;
          cars = data.cars.filter((c) => c && typeof c === 'object' && c.id);
          if (!saveCars()) { cars = before; return; }
          if (data.settings) { settings = Object.assign({}, DEFAULTS, data.settings); save(KEY_SETTINGS, settings); }
          alert('Restored ' + cars.length + ' cars.');
          go('#/');
        } catch (err) { alert('That file is not a Flip Tracker backup.'); }
      };
      reader.readAsText(file);
    });
    $('g-wipe').addEventListener('click', () => {
      if (!cars.length) return;
      if (confirm('Delete all ' + cars.length + ' cars? This cannot be undone.')) { cars = []; saveCars(); go('#/'); }
    });
  }

  // ---------- Screens ----------
  function render() {
    const h = location.hash || '#/';
    const parts = h.replace(/^#\/?/, '').split('/');
    $('tab-cars').classList.toggle('on', parts[0] !== 'check');
    $('tab-check').classList.toggle('on', parts[0] === 'check');
    if (parts[0] === 'check') renderCheck();
    else if (parts[0] === 'add') renderCarForm(null);
    else if (parts[0] === 'settings') renderSettings();
    else if ((parts[0] === 'car' || parts[0] === 'edit') && findCar(parts[1])) {
      const car = findCar(parts[1]);
      if (parts[0] === 'car') renderCar(car); else renderCarForm(car);
    } else renderHome();
  }
  let lastRoute = null;
  window.addEventListener('hashchange', () => {
    render();
    const route = (location.hash || '#/').split('/')[1] || '';
    if (route !== lastRoute) window.scrollTo(0, 0);
    lastRoute = route;
  });
  render();

  // ---------- Works offline (service worker) ----------
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      const showUpdate = (w) => {
        $('update-banner').hidden = false;
        $('btn-reload').onclick = () => w.postMessage('skipWaiting');
      };
      if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w);
        });
      });
    }).catch(() => { /* offline copy not available, app still works */ });
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return; reloaded = true; location.reload();
    });
  }
})();
