'use strict';
// Logic acceptance tests run the selected portfolio script.js inside a Node vm
// with stubbed DOM objects and an in-memory localStorage, then exercises its functions and compares
// report output with expected_values.json (computed independently by expected_values_generator.js).
// Usage: node tests/logic.cjs <script.js> <expected_values.json> <private output json>
const fs = require('fs');
const vm = require('vm');
const crypto = require('crypto');

const scriptPath = process.argv[2];
const expected = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const src = fs.readFileSync(scriptPath, 'utf8');

function makeStub() {
  const handler = {
    get: (t, p) => {
      if (p === Symbol.iterator) return function* () {};
      if (p === 'then') return undefined;
      if (p === 'length') return 0;
      return new Proxy(function () {}, handler);
    },
    set: () => true,
    apply: () => new Proxy(function () {}, handler),
    construct: () => new Proxy(function () {}, handler)
  };
  return new Proxy(function () {}, handler);
}
function makeContext() {
  const store = new Map();
  const ctx = {
    document: makeStub(), window: makeStub(), Intl, Date, Math, JSON, Object, Array, Number, String, Set, Map, Error, Boolean, RegExp, Promise, console,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
  };
  ctx.__store = store;
  vm.createContext(ctx);
  const api = vm.runInContext(src + '\n;({ campusFoodLinkDB, buildInitialDatabase, buildDemoDatabase, loadDemoData, validateStudentOrder, createOrder, advanceOrderStatus, beginPreparingOrder, rejectOrder, computeReports, getReportsForAccount, validateReportCriteria, STATUS_LIST, ALLOWED_TRANSITIONS, DEMO_FIXTURE, saveDatabase })', ctx);
  return { ctx, api };
}

const results = [];
function record(id, parts) {
  const pass = parts.every((p) => p.pass);
  results.push({ id, result: pass ? 'Pass' : 'Fail', parts });
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const snap = (o) => JSON.stringify(o);

// ---------- common helpers ----------
function demoApp() {
  const { ctx, api } = makeContext();
  const r = api.loadDemoData(3);
  if (!r.ok) throw new Error('demo load failed');
  return { ctx, api, db: api.campusFoodLinkDB };
}
const statuses = ['Order Placed', 'Preparing', 'Ready for Pickup', 'Completed', 'Rejected'];

// ---------- report comparison ----------
function compareCase(api, db, c) {
  const crit = { from: c.criteria.from, to: c.criteria.to, vendorId: c.criteria.vendor ? String(c.criteria.vendor) : '' };
  const r = api.computeReports(db, crit);
  const diffs = [];
  const chk = (name, a, b) => { if (!eq(a, b)) diffs.push(name + ': app=' + JSON.stringify(a) + ' expected=' + JSON.stringify(b)); };
  if (!r.ok) return { diffs: ['report refused: ' + r.errors.join(' ')], r };
  chk('orderCount', r.orderCount, c.orderCount);
  chk('vendor rows', r.volume.rows.map((x) => [x.business_name, x.ordersPlaced, statuses.map((s) => x.byStatus[s]), x.netCents, x.itemsSold, x.avgCents, x.reconciles]),
    c.volume.map((x) => [x.vendor, x.placed, statuses.map((s) => x.byStatus[s]), x.net, x.items, x.avg, true]));
  chk('volume totals', [r.volume.totals.ordersPlaced, r.volume.totals.netCents, r.volume.totals.itemsSold, r.volume.totals.avgCents, r.volume.totals.reconciles], [c.volumeTotals.placed, c.volumeTotals.net, c.volumeTotals.items, c.volumeTotals.avg, true]);
  chk('hours', r.peak.hours, c.peak.hours);
  chk('weekdays', r.peak.weekdays, c.peak.weekdays);
  chk('peak hours', [r.peak.peakHours, r.peak.peakHourCount], [c.peak.peakHours, c.peak.peakCount]);
  chk('peak weekdays', [r.peak.peakWeekdays, r.peak.peakWeekdayCount], [c.peak.peakWeekdays, c.peak.peakWeekdayCount]);
  const appDays = {}; r.peak.days.forEach((d) => { if (d.count) appDays[d.date] = d.count; });
  chk('days with orders', appDays, c.peak.days);
  chk('per-vendor peak', r.peak.perVendor.map((x) => [x.business_name, x.peakHours, x.peakCount]), c.peak.perVendor.map((x) => [x.vendor, x.peakHours, x.count]));
  const u = r.usage, e = c.usage;
  chk('usage', [u.totalOrders, u.distinctStudents, u.ordersPerStudent, statuses.map((s) => u.byStatus[s]), u.transitions, u.deductedCents, u.refundedCents, u.netCents, u.vendorsWithOrders, u.firstOrderAt, u.lastOrderAt, u.reconciles],
    [e.total, e.students, e.perStudent, statuses.map((s) => e.byStatus[s]), e.transitions, e.deducted, e.refunded, e.net, e.vendorsWithOrders, e.first, e.last, true]);
  return { diffs, r };
}

// ================= AT-R1, R2, R3: all seven expected cases =================
{
  const { api, db } = demoApp();
  const perCase = expected.cases.map((c) => ({ id: c.id, diffs: compareCase(api, db, c).diffs }));
  record('AT-R1-R3#combined', perCase.map((c) => ({
    name: c.id + ': all three report families match independently calculated values',
    pass: c.diffs.length === 0,
    actual: c.diffs.length ? c.diffs : 'All compared report fields match'
  })));
}

// ================= AT-R4: boundaries via API =================
{
  const { api, db } = demoApp();
  const parts = [];
  const rep = (from, to) => api.computeReports(db, { from, to, vendorId: '' });
  const d19 = rep('2026-10-19', '2026-10-19');
  parts.push({ name: '2026-10-19 only includes 00:00:00.000Z and 23:59:59.999Z orders', pass: d19.orderCount === 7 && d19.peak.hours[0] === 1 && d19.peak.hours[23] === 1, actual: 'orders ' + d19.orderCount + ', hour0 ' + d19.peak.hours[0] + ', hour23 ' + d19.peak.hours[23] });
  const d20 = rep('2026-10-20', '2026-10-20');
  parts.push({ name: '2026-10-20 only excludes 10-19 23:59:59.999Z and 10-21 00:00:00.000Z', pass: d20.orderCount === 8 && d20.peak.hours[0] === 0 && d20.peak.hours[23] === 1, actual: 'orders ' + d20.orderCount + ', hour0 ' + d20.peak.hours[0] + ', hour23 ' + d20.peak.hours[23] });
  const d21 = rep('2026-10-21', '2026-10-21');
  parts.push({ name: '2026-10-21 includes 00:00:00.000Z, 11:59:59.999Z (hour 11), 12:00:00.000Z (hour 12)', pass: d21.orderCount === 7 && d21.peak.hours[0] === 1 && d21.peak.hours[11] === 1 && d21.peak.hours[12] === 3, actual: 'orders ' + d21.orderCount + ', h0 ' + d21.peak.hours[0] + ', h11 ' + d21.peak.hours[11] + ', h12 ' + d21.peak.hours[12] });
  const all = rep('', '');
  parts.push({ name: 'order at 12:59:59.999Z counts in hour 12 and 13:00:00.000Z in hour 13 (R-ALL hours 12=13, 13=1)', pass: all.peak.hours[12] === 13 && all.peak.hours[13] === 1, actual: 'h12 ' + all.peak.hours[12] + ', h13 ' + all.peak.hours[13] });
  const sum = [d19, d20, d21, rep('2026-10-22', '2026-10-22')].reduce((s, r) => s + r.orderCount, 0);
  parts.push({ name: 'four consecutive single days partition all 29 orders (no order lost or double counted)', pass: sum === 29, actual: 'sum ' + sum });
  record('AT-R4', parts);
}

// ================= AT-R5 (logic): empty data =================
{
  const { api, db } = demoApp();
  const base = makeContext().api;
  const parts = [];
  const check = (label, r) => {
    const ok = r.ok && r.orderCount === 0 && r.volume.totals.netCents === 0 && r.volume.totals.avgCents === null && r.usage.ordersPerStudent === null && r.peak.peakHours.length === 0 && r.peak.peakWeekdays.length === 0 && r.usage.firstOrderAt === null && r.volume.rows.every((x) => x.avgCents === null && x.ordersPlaced === 0);
    parts.push({ name: label + ': zeros, null averages (displayed n/a), no peak, no exception', pass: ok, actual: ok ? 'ok' : JSON.stringify(r).slice(0, 200) });
  };
  check('baseline with no orders', base.computeReports(base.campusFoodLinkDB, { from: '', to: '', vendorId: '' }));
  check('range 2026-10-25 to 2026-10-26', api.computeReports(db, { from: '2026-10-25', to: '2026-10-26', vendorId: '' }));
  check('vendor 4 (no orders)', api.computeReports(db, { from: '', to: '', vendorId: '4' }));
  record('AT-R5#logic', parts);
}

// ================= AT-R6: rejected handling =================
{
  const { api, db } = demoApp();
  const r = api.computeReports(db, { from: '', to: '', vendorId: '' });
  const rej = db.orders.filter((o) => o.current_status === 'Rejected');
  const rejTotalC = rej.reduce((s, o) => s + Math.round(o.order_total * 100), 0);
  const allC = db.orders.reduce((s, o) => s + Math.round(o.order_total * 100), 0);
  const rejQty = db.orderItems.filter((i) => rej.some((o) => o.order_id === i.order_id)).reduce((s, i) => s + i.quantity, 0);
  const allQty = db.orderItems.reduce((s, i) => s + i.quantity, 0);
  record('AT-R6', [
    { name: 'Rejected orders counted in placed and status counts', pass: r.volume.totals.ordersPlaced === 29 && r.usage.byStatus.Rejected === 3, actual: 'placed ' + r.volume.totals.ordersPlaced + ', rejected ' + r.usage.byStatus.Rejected },
    { name: 'Rejected orders excluded from net value and items sold', pass: r.volume.totals.netCents === allC - rejTotalC && r.volume.totals.itemsSold === allQty - rejQty, actual: 'net ' + r.volume.totals.netCents + ' = ' + allC + ' - ' + rejTotalC + '; items ' + r.volume.totals.itemsSold + ' = ' + allQty + ' - ' + rejQty },
    { name: 'Rejected orders included in demand (hour counts sum to 29)', pass: r.peak.hours.reduce((a, b) => a + b, 0) === 29, actual: 'sum ' + r.peak.hours.reduce((a, b) => a + b, 0) }
  ]);
}

// ================= AT-R7 (logic): new order changes totals by exactly that order =================
{
  const { api, db } = demoApp();
  const before = api.computeReports(db, { from: '', to: '', vendorId: '' });
  const sel = [{ menu_item_id: 4, quantity: 1 }, { menu_item_id: 5, quantity: 1 }];
  const v = api.validateStudentOrder(db, 1, 2, sel);
  api.createOrder(db, 1, 2, sel, '2026-10-22T20:00:00.000Z');
  const after = api.computeReports(db, { from: '', to: '', vendorId: '' });
  record('AT-R7#logic', [{ name: 'one new $9.50 Campus Grill order changes orders +1, net +950c, items +2, hour 20 +1, usage net +950', pass: v.canContinue && after.orderCount === before.orderCount + 1 && after.volume.totals.netCents === before.volume.totals.netCents + 950 && after.volume.totals.itemsSold === before.volume.totals.itemsSold + 2 && after.peak.hours[20] === before.peak.hours[20] + 1 && after.usage.netCents === before.usage.netCents + 950 && after.usage.reconciles, actual: 'orders ' + before.orderCount + '->' + after.orderCount + ', net ' + before.volume.totals.netCents + '->' + after.volume.totals.netCents + ', h20 ' + before.peak.hours[20] + '->' + after.peak.hours[20] }]);
}

// ================= AT-R9: invalid criteria =================
{
  const { api, db } = demoApp();
  const parts = [];
  const bad = (label, crit, msg) => { const r = api.computeReports(db, crit); parts.push({ name: label, pass: !r.ok && r.errors.join(' ').includes(msg), actual: JSON.stringify(r.errors || r).slice(0, 120) }); };
  bad('From after To', { from: '2026-10-22', to: '2026-10-19', vendorId: '' }, 'From date must not be after To date.');
  bad('2026-13-01', { from: '2026-13-01', to: '', vendorId: '' }, 'From date must be a valid date in the form YYYY-MM-DD.');
  bad('2026-02-30', { from: '', to: '2026-02-30', vendorId: '' }, 'To date must be a valid date in the form YYYY-MM-DD.');
  bad('10/19/2026', { from: '10/19/2026', to: '', vendorId: '' }, 'valid date in the form YYYY-MM-DD');
  const big = api.computeReports(db, { from: '2026-01-01', to: '2026-12-31', vendorId: '' });
  parts.push({ name: '>92 days: report still computed, day series replaced by the limit message, other tables present', pass: big.ok && big.peak.dayLimitError && big.peak.days.length === 0 && big.peak.hours.length === 24 && big.orderCount === 29, actual: big.ok ? big.peak.dayLimitError : 'refused' });
  const ok92 = api.computeReports(db, { from: '2026-10-01', to: '2026-12-31', vendorId: '' });
  parts.push({ name: '92 days exactly (2026-10-01 to 2026-12-31) still shows the day series', pass: ok92.ok && !ok92.peak.dayLimitError && ok92.peak.days.length === 92, actual: 'days ' + ok92.peak.days.length });
  record('AT-R9', parts);
}

// ================= AT-F1: reconciliation after demo load and after new activity =================
function reconcile(api, db) {
  const bad = [];
  db.accounts.filter((a) => a.role === 'Student').forEach((a) => {
    const opening = a.account_id === 1 ? 5000 : 10000;
    const sum = db.transactionLog.filter((t) => t.account_id === a.account_id).reduce((s, t) => s + Math.round(t.amount * 100), 0);
    if (opening + sum !== Math.round(a.balance * 100)) bad.push('acct ' + a.account_id + ' opening ' + opening + ' + log ' + sum + ' != balance ' + Math.round(a.balance * 100));
  });
  return bad;
}
{
  const { api, db } = demoApp();
  const parts = [];
  const bal = {}; db.accounts.filter((a) => a.role === 'Student').forEach((a) => { bal[a.account_id] = Math.round(a.balance * 100); });
  parts.push({ name: 'after demo load: balances equal approved expected table', pass: eq(bal, expected.balances), actual: JSON.stringify(bal) });
  parts.push({ name: 'after demo load: opening + sum(log) = balance for every student', pass: reconcile(api, db).length === 0, actual: reconcile(api, db).join('; ') || 'all reconcile' });
  // new order, reject, retries
  api.createOrder(db, 1, 2, [{ menu_item_id: 4, quantity: 1 }, { menu_item_id: 5, quantity: 1 }], '2026-10-22T20:00:00.000Z');
  parts.push({ name: 'after a new order: reconciles', pass: reconcile(api, db).length === 0, actual: reconcile(api, db).join('; ') || 'ok' });
  const newId = db.orders[db.orders.length - 1].order_id;
  const rej = api.rejectOrder(db, newId, 4);
  const rej2 = api.rejectOrder(db, newId, 4);
  parts.push({ name: 'after reject (and a repeated reject): reconciles; balance restored; exactly one refund row', pass: rej === true && rej2 === false && reconcile(api, db).length === 0 && db.transactionLog.filter((t) => t.order_id === newId && t.transaction_type === 'Order Refund').length === 1 && Math.round(db.accounts[0].balance * 100) === 3300, actual: 'reject ' + rej + '/' + rej2 + ', maria balance ' + db.accounts[0].balance });
  record('AT-F1', parts);
}

// ================= AT-F2: totals and row counts =================
{
  const { api, db } = demoApp();
  const parts = [];
  const mismatches = db.orders.filter((o) => {
    const sum = db.orderItems.filter((i) => i.order_id === o.order_id).reduce((s, i) => s + Math.round(i.price_at_order * 100) * i.quantity, 0);
    return sum !== Math.round(o.order_total * 100);
  });
  parts.push({ name: 'order_total = sum(quantity x price_at_order) for all 29 orders', pass: db.orders.length === 29 && mismatches.length === 0, actual: 'orders ' + db.orders.length + ', mismatches ' + mismatches.length });
  const ded = (id) => db.transactionLog.filter((t) => t.order_id === id && t.transaction_type === 'Order Deduction').length;
  const ref = (id) => db.transactionLog.filter((t) => t.order_id === id && t.transaction_type === 'Order Refund').length;
  const rejIds = db.orders.filter((o) => o.current_status === 'Rejected').map((o) => o.order_id);
  parts.push({ name: 'exactly one deduction per order; refund only for Rejected orders (ids 5, 14, 26)', pass: db.orders.every((o) => ded(o.order_id) === 1) && db.orders.every((o) => ref(o.order_id) === (rejIds.includes(o.order_id) ? 1 : 0)) && eq(rejIds, [5, 14, 26]), actual: 'rejected ' + rejIds.join(',') });
  parts.push({ name: 'structure counts: 29 deductions, 3 refunds, 98 history rows, 38 order items', pass: db.transactionLog.filter((t) => t.transaction_type === 'Order Deduction').length === 29 && db.transactionLog.filter((t) => t.transaction_type === 'Order Refund').length === 3 && db.orderStatusHistory.length === 98 && db.orderItems.length === 38, actual: 'ded ' + db.transactionLog.filter((t) => t.transaction_type === 'Order Deduction').length + ', ref ' + db.transactionLog.filter((t) => t.transaction_type === 'Order Refund').length + ', hist ' + db.orderStatusHistory.length + ', items ' + db.orderItems.length });
  const refundsMatch = db.transactionLog.filter((t) => t.transaction_type === 'Order Refund').every((t) => { const d = db.transactionLog.find((x) => x.order_id === t.order_id && x.transaction_type === 'Order Deduction'); return Math.round(t.amount * 100) === -Math.round(d.amount * 100) && Math.round(t.amount * 100) === Math.round(db.orders.find((o) => o.order_id === t.order_id).order_total * 100); });
  parts.push({ name: 'each refund equals minus its deduction and the order total', pass: refundsMatch, actual: refundsMatch ? 'ok' : 'mismatch' });
  record('AT-F2', parts);
}

// ================= AT-F3: failed submissions change nothing =================
{
  const { api, db, ctx } = demoApp();
  const before = snap(db) + '|' + ctx.__store.get('campusFoodLinkDB');
  const cases = [
    ['empty cart', () => api.validateStudentOrder(db, 1, 1, [])],
    ['quantity 0', () => api.validateStudentOrder(db, 1, 1, [{ menu_item_id: 1, quantity: 0 }])],
    ['over balance (Maria $33.00, 9 x $4.50 = $40.50)', () => api.validateStudentOrder(db, 1, 1, [{ menu_item_id: 1, quantity: 9 }])],
    ['inactive item 7', () => api.validateStudentOrder(db, 1, 2, [{ menu_item_id: 7, quantity: 1 }])],
    ['vendor account as buyer', () => api.validateStudentOrder(db, 2, 1, [{ menu_item_id: 1, quantity: 1 }])],
    ['Administrator as buyer', () => api.validateStudentOrder(db, 3, 1, [{ menu_item_id: 1, quantity: 1 }])],
    ['item from another vendor', () => api.validateStudentOrder(db, 1, 1, [{ menu_item_id: 4, quantity: 1 }])],
    ['unknown item id', () => api.validateStudentOrder(db, 1, 1, [{ menu_item_id: 999, quantity: 1 }])]
  ];
  const out = cases.map(([n, f]) => { const r = f(); return { n, blocked: r.canContinue === false, reason: r.reason }; });
  record('AT-F3', [
    { name: 'all 8 invalid submissions are refused with a reason', pass: out.every((x) => x.blocked), actual: out.map((x) => x.n + ' -> ' + x.reason).join(' | ') },
    { name: 'database object and stored text identical before and after', pass: before === snap(db) + '|' + ctx.__store.get('campusFoodLinkDB'), actual: 'identical' }
  ]);
}

// ================= AT-F4: status changes add no log rows; reject adds one =================
{
  const { api, db } = demoApp();
  const placedId = 19; // Maria's Order Placed order at Campus Grill (vendor account 4)
  const logLen = db.transactionLog.length;
  const bal = snap(db.accounts.map((a) => a.balance));
  const s1 = api.advanceOrderStatus(db, placedId, 'Preparing', 4);
  const s2 = api.advanceOrderStatus(db, placedId, 'Ready for Pickup', 4);
  const s3 = api.advanceOrderStatus(db, placedId, 'Completed', 4);
  const afterAdvance = db.transactionLog.length;
  const balSame = bal === snap(db.accounts.map((a) => a.balance));
  const rejId = 15; // Order Placed at Brick Oven (vendor account 2)
  const r = api.rejectOrder(db, rejId, 2);
  record('AT-F4', [
    { name: 'Preparing, Ready for Pickup, Completed all succeed and add no TransactionLog row and change no balance', pass: s1 && s2 && s3 && afterAdvance === logLen && balSame, actual: 'steps ' + [s1, s2, s3] + ', log ' + logLen + '->' + afterAdvance },
    { name: 'rejection adds exactly one TransactionLog row (an Order Refund)', pass: r && db.transactionLog.length === logLen + 1 && db.transactionLog[db.transactionLog.length - 1].transaction_type === 'Order Refund', actual: 'log ' + logLen + '->' + db.transactionLog.length }
  ]);
}

// ================= AT-V3: invalid transitions refused with no writes =================
{
  const { api, db, ctx } = demoApp();
  // order ids by status: Placed 15; Preparing 11; Ready 10; Completed 1; Rejected 5
  const calls = [
    ['Placed -> Ready for Pickup', 15, 'Ready for Pickup', 2], ['Placed -> Completed', 15, 'Completed', 2], ['Placed -> Rejected via advance', 15, 'Rejected', 2],
    ['Preparing -> Completed', 11, 'Completed', 4], ['Preparing -> Preparing', 11, 'Preparing', 4], ['Preparing -> Order Placed (back)', 11, 'Order Placed', 4],
    ['Ready -> Preparing (back)', 10, 'Preparing', 5], ['Ready -> Ready', 10, 'Ready for Pickup', 5],
    ['Completed -> Preparing', 1, 'Preparing', 2], ['Completed -> Completed', 1, 'Completed', 2], ['Completed -> Ready', 1, 'Ready for Pickup', 2],
    ['Rejected -> Preparing', 5, 'Preparing', 4], ['Rejected -> Completed', 5, 'Completed', 4], ['unknown order', 999, 'Preparing', 2], ['unknown status', 15, 'Archived', 2]
  ];
  const parts = calls.map(([n, id, st, acct]) => { const before = snap(db) + ctx.__store.get('campusFoodLinkDB'); const r = api.advanceOrderStatus(db, id, st, acct); const same = before === snap(db) + ctx.__store.get('campusFoodLinkDB'); return { name: n, pass: r === false && same, actual: 'returned ' + r + ', storage ' + (same ? 'unchanged' : 'CHANGED') }; });
  const rj = [['reject a Preparing order', 11, 4], ['reject a Ready order', 10, 5], ['reject a Completed order', 1, 2], ['reject a Rejected order', 5, 4]].map(([n, id, acct]) => { const before = snap(db); const r = api.rejectOrder(db, id, acct); return { name: n, pass: r === false && before === snap(db), actual: 'returned ' + r }; });
  record('AT-V3', parts.concat(rj));
}

// ================= AT-V4 (function level): ownership and role =================
{
  const { api, db, ctx } = demoApp();
  const parts = [];
  const attempt = (label, f) => { const before = snap(db) + ctx.__store.get('campusFoodLinkDB'); const r = f(); parts.push({ name: label, pass: r === false && before === snap(db) + ctx.__store.get('campusFoodLinkDB'), actual: 'returned ' + r + ', storage unchanged' }); };
  attempt('vendor3 (account 5) beginPreparingOrder on Campus Grill order 19', () => api.beginPreparingOrder(db, 19, 5));
  attempt('vendor3 advanceOrderStatus(19, Preparing)', () => api.advanceOrderStatus(db, 19, 'Preparing', 5));
  attempt('vendor3 rejectOrder(19)', () => api.rejectOrder(db, 19, 5));
  attempt('Tony (account 2) rejectOrder(19)', () => api.rejectOrder(db, 19, 2));
  attempt('Student Maria (account 1) beginPreparingOrder(19)', () => api.beginPreparingOrder(db, 19, 1));
  attempt('Student Maria advanceOrderStatus(19, Preparing)', () => api.advanceOrderStatus(db, 19, 'Preparing', 1));
  attempt('Student Maria rejectOrder(19)', () => api.rejectOrder(db, 19, 1));
  attempt('Administrator (account 3) beginPreparingOrder(19)', () => api.beginPreparingOrder(db, 19, 3));
  attempt('Administrator advanceOrderStatus(19, Preparing)', () => api.advanceOrderStatus(db, 19, 'Preparing', 3));
  attempt('Administrator rejectOrder(19)', () => api.rejectOrder(db, 19, 3));
  attempt('vendor account 4 acting on a Brick Oven order (15)', () => api.beginPreparingOrder(db, 15, 4));
  const ok = api.beginPreparingOrder(db, 19, 4);
  parts.push({ name: 'owning vendor (account 4) beginPreparingOrder(19) succeeds', pass: ok === true && db.orders.find((o) => o.order_id === 19).current_status === 'Preparing', actual: 'returned ' + ok });
  record('AT-V4#logic', parts);
}

// ================= AT-V6 (function level): exactly-once refund =================
{
  const { api, db, ctx } = demoApp();
  const parts = [];
  const rows = (id) => db.transactionLog.filter((t) => t.order_id === id && t.transaction_type === 'Order Refund').length;
  api.createOrder(db, 1, 1, [{ menu_item_id: 1, quantity: 2 }, { menu_item_id: 2, quantity: 1 }], '2026-10-23T09:00:00.000Z');
  const id = db.orders[db.orders.length - 1].order_id;
  const balBefore = Math.round(db.accounts[0].balance * 100);
  const first = api.rejectOrder(db, id, 2);
  const balAfter = Math.round(db.accounts[0].balance * 100);
  const state1 = snap(db) + ctx.__store.get('campusFoodLinkDB');
  const repeats = [api.rejectOrder(db, id, 2), api.rejectOrder(db, id, 2), api.rejectOrder(db, id, 2)];
  parts.push({ name: 'first reject succeeds: status Rejected, one refund row, balance +1225c', pass: first === true && rows(id) === 1 && balAfter === balBefore + 1225 && db.orders.find((o) => o.order_id === id).current_status === 'Rejected', actual: 'balance ' + balBefore + '->' + balAfter });
  parts.push({ name: 'three repeated rejectOrder calls return false and change nothing', pass: repeats.every((x) => x === false) && state1 === snap(db) + ctx.__store.get('campusFoodLinkDB') && rows(id) === 1, actual: repeats.join(',') });
  // reload simulation: rebuild from stored text, retry
  const reloaded = JSON.parse(ctx.__store.get('campusFoodLinkDB'));
  const retry = api.rejectOrder(reloaded, id, 2);
  parts.push({ name: 'after a simulated reload (database rebuilt from stored text) a retry changes nothing', pass: retry === false && JSON.stringify(reloaded) === JSON.stringify(JSON.parse(ctx.__store.get('campusFoodLinkDB'))), actual: 'retry ' + retry });
  // reject after Preparing
  api.createOrder(db, 1, 1, [{ menu_item_id: 3, quantity: 1 }], '2026-10-23T10:00:00.000Z');
  const id2 = db.orders[db.orders.length - 1].order_id;
  api.advanceOrderStatus(db, id2, 'Preparing', 2);
  const before2 = snap(db);
  const late = api.rejectOrder(db, id2, 2);
  parts.push({ name: 'reject after Preparing fails, no refund', pass: late === false && snap(db) === before2 && rows(id2) === 0, actual: 'returned ' + late });
  // integrity guards
  api.createOrder(db, 1, 1, [{ menu_item_id: 3, quantity: 1 }], '2026-10-23T11:00:00.000Z');
  const id3 = db.orders[db.orders.length - 1].order_id;
  const ded = db.transactionLog.find((t) => t.order_id === id3 && t.transaction_type === 'Order Deduction');
  ded.amount = -1.00; // corrupt the deduction row to confirm the guard refuses an inconsistent record
  const b3 = snap(db);
  const corrupt = api.rejectOrder(db, id3, 2);
  parts.push({ name: 'a deduction row that does not equal the order total makes rejectOrder refuse (no writes)', pass: corrupt === false && snap(db) === b3, actual: 'returned ' + corrupt });
  record('AT-V6#logic', parts);
}

// ================= AT-S4 (b): validate with inactive item =================
{
  const { api, db, ctx } = demoApp();
  const before = snap(db) + ctx.__store.get('campusFoodLinkDB');
  const r = api.validateStudentOrder(db, 1, 2, [{ menu_item_id: 7, quantity: 1 }]);
  record('AT-S4#logic', [{ name: 'validateStudentOrder with inactive item 7 returns canContinue:false "One or more selected items are not available."; storage unchanged', pass: r.canContinue === false && r.reason === 'One or more selected items are not available.' && before === snap(db) + ctx.__store.get('campusFoodLinkDB'), actual: JSON.stringify(r) }]);
}

// ================= AT-A2 (function level): role checks =================
{
  const { api, db, ctx } = demoApp();
  const parts = [];
  for (const [label, id] of [['Maria (Student 1)', 1], ['Tony (Vendor 2)', 2], ['vendor2 (account 4)', 4], ['unknown account 999', 999]]) {
    const before = snap(db) + ctx.__store.get('campusFoodLinkDB');
    const rep = api.getReportsForAccount(db, id, { from: '', to: '', vendorId: '' });
    const load = api.loadDemoData(id);
    parts.push({ name: label + ': getReportsForAccount and loadDemoData refused, storage unchanged', pass: rep.ok === false && rep.errors[0].startsWith('Only the Administrator role') && load.ok === false && before === snap(db) + ctx.__store.get('campusFoodLinkDB'), actual: rep.errors[0] + ' / ' + load.reason });
  }
  const ar = api.getReportsForAccount(db, 3, { from: '', to: '', vendorId: '' });
  parts.push({ name: 'Administrator (account 3) gets the report', pass: ar.ok === true && ar.orderCount === 29, actual: 'orders ' + ar.orderCount });
  const b = snap(db);
  const v1 = api.validateStudentOrder(db, 3, 1, [{ menu_item_id: 1, quantity: 1 }]);
  const v2 = api.advanceOrderStatus(db, 19, 'Preparing', 3);
  parts.push({ name: 'Administrator cannot place orders or change status', pass: v1.reason === 'Only Student accounts may place orders.' && v2 === false && b === snap(db), actual: v1.reason + ' / ' + v2 });
  record('AT-A2#logic', parts);
}

// ================= AT-D1 (data part): demo structure and baseline restore =================
{
  const { api, db } = demoApp();
  const base = api.buildInitialDatabase();
  const st = {}; statuses.forEach((s) => { st[s] = db.orders.filter((o) => o.current_status === s).length; });
  record('AT-D1#logic', [
    { name: 'loader result: 29 orders, 4 vendors, 10 accounts, 3 Administrator-visible refunds', pass: db.orders.length === 29 && db.vendors.length === 4 && db.accounts.length === 10 && db.transactionLog.filter((t) => t.transaction_type === 'Order Refund').length === 3, actual: 'orders ' + db.orders.length + ', vendors ' + db.vendors.length + ', accounts ' + db.accounts.length },
    { name: 'status mix 20 Completed, 3 Rejected, 2 Ready for Pickup, 2 Preparing, 2 Order Placed', pass: st.Completed === 20 && st.Rejected === 3 && st['Ready for Pickup'] === 2 && st.Preparing === 2 && st['Order Placed'] === 2, actual: JSON.stringify(st) },
    { name: 'standard baseline: Maria $50.00, 3 accounts, 1 vendor, 3 menu items, empty order tables', pass: base.accounts[0].balance === 50 && base.accounts.length === 3 && base.vendors.length === 1 && base.menuItems.length === 3 && base.orders.length === 0 && base.orderItems.length === 0 && base.orderStatusHistory.length === 0 && base.transactionLog.length === 0, actual: 'ok' }
  ]);
}

const out = { executedBy: process.env.CFL_TEST_EXECUTOR || 'Local runner (operator not specified)', method: 'Node vm running the portfolio release script.js with stubbed DOM and in-memory localStorage', scriptSha256: crypto.createHash('sha256').update(src).digest('hex'), expectedSha256: crypto.createHash('sha256').update(fs.readFileSync(process.argv[3])).digest('hex'), executedAt: new Date().toISOString(), results };
fs.writeFileSync(process.argv[4], JSON.stringify(out, null, 1));
for (const r of results) console.log((r.result === 'Pass' ? 'PASS ' : 'FAIL ') + r.id + ' (' + r.parts.length + ' checks)' + (r.result === 'Fail' ? ' :: ' + r.parts.filter((p) => !p.pass).map((p) => p.name + ' -> ' + p.actual).join(' || ') : ''));
console.log('\n' + results.filter((r) => r.result === 'Pass').length + ' of ' + results.length + ' logic groups passed');
process.exit(results.every((r) => r.result === 'Pass') ? 0 : 1);
