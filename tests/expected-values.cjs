'use strict';
// Independent expected-value generator for the R4 demo data set.
// It reads ONLY the DEMO_FIXTURE block from the R4 script.js (plain data) and
// computes balances and the three reports with its own code. It does not
// load or call any application function. Usage:
//   node expected_values_generator.js <path to script.js> <output folder>
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/\/\* DEMO_FIXTURE_BEGIN \*\/\s*const DEMO_FIXTURE = ([\s\S]*?);\s*\/\* DEMO_FIXTURE_END \*\//);
if (!m) throw new Error('fixture block not found');
const F = new Function('return ' + m[1])();
const outDir = process.argv[3];

// Baseline data that the application seeds (Unit 6 baseline plus the Administrator account).
const baseVendors = [{ vendor_id: 1, business_name: 'Brick Oven Express' }];
const baseMenu = [{ id: 1, v: 1, n: 'Margherita Pizza Slice', p: 450 }, { id: 2, v: 1, n: 'Garlic Breadsticks', p: 325 }, { id: 3, v: 1, n: 'Bottled Water', p: 175 }];
const vendors = baseVendors.concat(F.vendors.map((v) => ({ vendor_id: v.vendor_id, business_name: v.business_name })));
const menu = baseMenu.concat(F.menuItems.map((i) => ({ id: i.menu_item_id, v: i.vendor_id, n: i.name, p: Math.round(i.price * 100), active: i.is_active })));
const price = (id) => menu.find((x) => x.id === id).p;
const STATUSES = ['Order Placed', 'Preparing', 'Ready for Pickup', 'Completed', 'Rejected'];
const stepsOf = { 'Order Placed': 0, 'Preparing': 1, 'Ready for Pickup': 2, 'Completed': 3, 'Rejected': 1 };

// Orders
const orders = F.orders.map((o, i) => {
  const total = o.items.reduce((s, [id, q]) => s + price(id) * q, 0);
  const qty = o.items.reduce((s, [, q]) => s + q, 0);
  return { id: i + 1, student: o.student, vendor: o.vendor, at: o.at, status: o.path, totalC: total, qty, rows: 1 + stepsOf[o.path] };
});

// Student balances (cents)
const opening = { 1: 5000 };
F.accounts.filter((a) => a.role === 'Student').forEach((a) => { opening[a.account_id] = Math.round(a.balance * 100); });
const balance = Object.assign({}, opening);
orders.forEach((o) => { balance[o.student] -= o.totalC; if (o.status === 'Rejected') balance[o.student] += o.totalC; });

const cur = (c) => (c === null ? 'n/a' : '$' + (c / 100).toFixed(2));
const ms = (iso) => Date.parse(iso);

function select(c) {
  const from = c.from ? ms(c.from + 'T00:00:00.000Z') : -Infinity;
  const to = c.to ? ms(c.to + 'T23:59:59.999Z') : Infinity;
  return orders.filter((o) => ms(o.at) >= from && ms(o.at) <= to && (!c.vendor || o.vendor === c.vendor));
}
const peaks = (arr) => { const mx = Math.max(...arr); return mx < 1 ? [] : arr.map((v, i) => (v === mx ? i : -1)).filter((i) => i >= 0); };

function report(c) {
  const O = select(c);
  const shown = c.vendor ? vendors.filter((v) => v.vendor_id === c.vendor) : vendors;
  const vol = shown.map((v) => {
    const vo = O.filter((o) => o.vendor === v.vendor_id);
    const nr = vo.filter((o) => o.status !== 'Rejected');
    const net = nr.reduce((s, o) => s + o.totalC, 0);
    const byStatus = {}; STATUSES.forEach((s) => { byStatus[s] = vo.filter((o) => o.status === s).length; });
    return { vendor: v.business_name, placed: vo.length, byStatus, net, items: nr.reduce((s, o) => s + o.qty, 0), counted: nr.length, avg: nr.length ? Math.floor((2 * net + nr.length) / (2 * nr.length)) : null };
  });
  const totNet = vol.reduce((s, r) => s + r.net, 0); const totCounted = vol.reduce((s, r) => s + r.counted, 0);
  const hours = new Array(24).fill(0), wd = new Array(7).fill(0), days = {};
  O.forEach((o) => { const d = new Date(o.at); hours[d.getUTCHours()]++; wd[d.getUTCDay()]++; days[o.at.slice(0, 10)] = (days[o.at.slice(0, 10)] || 0) + 1; });
  const perVendor = shown.map((v) => { const h = new Array(24).fill(0); O.filter((o) => o.vendor === v.vendor_id).forEach((o) => h[new Date(o.at).getUTCHours()]++); const p = peaks(h); return { vendor: v.business_name, peakHours: p, count: p.length ? h[p[0]] : 0 }; });
  const students = new Set(O.map((o) => o.student));
  const byStatus = {}; STATUSES.forEach((s) => { byStatus[s] = O.filter((o) => o.status === s).length; });
  const deducted = O.reduce((s, o) => s + o.totalC, 0);
  const refunded = O.filter((o) => o.status === 'Rejected').reduce((s, o) => s + o.totalC, 0);
  const ts = O.map((o) => o.at).sort();
  return {
    criteria: c, orderCount: O.length, volume: vol, volumeTotals: { placed: vol.reduce((s, r) => s + r.placed, 0), net: totNet, items: vol.reduce((s, r) => s + r.items, 0), avg: totCounted ? Math.floor((2 * totNet + totCounted) / (2 * totCounted)) : null },
    peak: { hours, weekdays: wd, days, peakHours: peaks(hours), peakCount: peaks(hours).length ? hours[peaks(hours)[0]] : 0, peakWeekdays: peaks(wd), peakWeekdayCount: peaks(wd).length ? wd[peaks(wd)[0]] : 0, perVendor },
    usage: { total: O.length, students: students.size, perStudent: students.size ? (O.length / students.size).toFixed(2) : null, byStatus, transitions: O.reduce((s, o) => s + o.rows - 1, 0), deducted, refunded, net: deducted - refunded, vendorsWithOrders: new Set(O.map((o) => o.vendor)).size, first: ts[0] || null, last: ts[ts.length - 1] || null }
  };
}

const cases = [
  { id: 'R-ALL', desc: 'All dates, all vendors', from: '', to: '', vendor: null },
  { id: 'R-D1', desc: '2026-10-19 only (includes 00:00:00.000Z and 23:59:59.999Z orders)', from: '2026-10-19', to: '2026-10-19', vendor: null },
  { id: 'R-D20-21-V2', desc: '2026-10-20 to 2026-10-21, vendor 2 (Campus Grill)', from: '2026-10-20', to: '2026-10-21', vendor: 2 },
  { id: 'R-D22', desc: '2026-10-22 only (tie in peak hour)', from: '2026-10-22', to: '2026-10-22', vendor: null },
  { id: 'R-FROM21', desc: 'From 2026-10-21, no To date', from: '2026-10-21', to: '', vendor: null },
  { id: 'R-V4', desc: 'All dates, vendor 4 (Quiet Corner Cafe, no orders)', from: '', to: '', vendor: 4 },
  { id: 'R-EMPTY', desc: '2026-10-25 to 2026-10-26 (no orders)', from: '2026-10-25', to: '2026-10-26', vendor: null }
];
const results = cases.map((c) => Object.assign({ id: c.id, desc: c.desc }, report(c)));
const wdNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hh = (h) => String(h).padStart(2, '0') + ':00';

let md = '# R4 Demo Data Set and Independently Computed Expected Values\n\nGenerated by `expected_values_generator.js`, which reads only the `DEMO_FIXTURE` block of the R4 `script.js` and computes everything with its own code (integer cents, UTC). It calls no application function. **For Product Owner review before any acceptance test is executed.** Re-run: `node expected_values_generator.js <R4 script.js> <output folder>`.\n\n';
md += '## 1. Data set\n\nBaseline (unchanged, plus the simulated Administrator account): Maria Chen (Student, $50.00), Tony Russo (Vendor, owns Brick Oven Express), Alex Morgan (Administrator); Brick Oven Express with 3 items.\n\nAdded by "Load demo data":\n\n| Vendor (id) | Owner login | Menu (id, price, status) |\n|---|---|---|\n';
md += '| Brick Oven Express (1) | tony.russo@campus.edu | 1 Margherita Pizza Slice $4.50; 2 Garlic Breadsticks $3.25; 3 Bottled Water $1.75 (all active) |\n';
F.vendors.forEach((v) => { const acc = F.accounts.find((a) => a.account_id === v.account_id); md += '| ' + v.business_name + ' (' + v.vendor_id + ') | ' + acc.email + ' | ' + F.menuItems.filter((i) => i.vendor_id === v.vendor_id).map((i) => i.menu_item_id + ' ' + i.name + ' $' + i.price.toFixed(2) + (i.is_active ? '' : ' (INACTIVE)')).join('; ') + ' |\n'; });
md += '\nStudents: Maria Chen (id 1, $50.00), ' + F.accounts.filter((a) => a.role === 'Student').map((a) => a.name + ' (id ' + a.account_id + ', ' + a.email + ', $' + a.balance.toFixed(2) + ')').join(', ') + '. Student password: `student`; vendor password: `vendor`.\n\n';
md += '### Orders (' + orders.length + '), created in this order with these UTC timestamps\n\n| # | Student | Vendor | Items (id x qty) | Placed (UTC) | Final status | Total |\n|---|---|---|---|---|---|---|\n';
orders.forEach((o, i) => { md += '| ' + o.id + ' | ' + o.student + ' | ' + o.vendor + ' | ' + F.orders[i].items.map(([id, q]) => id + ' x ' + q).join(', ') + ' | ' + o.at + ' | ' + o.status + ' | ' + cur(o.totalC) + ' |\n'; });
md += '\nStatus path: Completed = Placed, Preparing, Ready for Pickup, Completed (each 5, 10, 15 minutes after placement); Rejected = rejected 5 minutes after placement with a full refund; others stop at the stated status.\n\n';
md += '### Expected final balances (cents-exact)\n\n| Account | Opening | Orders | Refunds | Expected balance | Check: opening + sum of log amounts |\n|---|---|---|---|---|---|\n';
Object.keys(opening).forEach((id) => { const mine = orders.filter((o) => String(o.student) === id); const ord = mine.reduce((s, o) => s + o.totalC, 0); const ref = mine.filter((o) => o.status === 'Rejected').reduce((s, o) => s + o.totalC, 0); md += '| ' + id + ' | ' + cur(opening[id]) + ' | -' + cur(ord) + ' | +' + cur(ref) + ' | ' + cur(balance[id]) + ' | ' + cur(opening[id] - ord + ref) + ' |\n'; });
md += '\nStructure checks: ' + orders.length + ' Order Deduction rows, ' + orders.filter((o) => o.status === 'Rejected').length + ' Order Refund rows (orders ' + orders.filter((o) => o.status === 'Rejected').map((o) => o.id).join(', ') + '), ' + orders.reduce((s, o) => s + o.rows, 0) + ' OrderStatusHistory rows, ' + F.orders.reduce((s, o) => s + o.items.length, 0) + ' OrderItem rows.\n\n';

md += '## 2. Expected report values\n\nAll times UTC. "Net" excludes Rejected orders. Averages round half up to the cent.\n';
results.forEach((r) => {
  md += '\n### ' + r.id + ': ' + r.desc + ' (orders in scope: ' + r.orderCount + ')\n\n';
  md += '**Report 1, Vendor Order Volume**\n\n| Vendor | Placed | Placed / Prep / Ready / Completed / Rejected | Net order value | Items sold | Average |\n|---|---|---|---|---|---|\n';
  r.volume.forEach((v) => { md += '| ' + v.vendor + ' | ' + v.placed + ' | ' + STATUSES.map((s) => v.byStatus[s]).join(' / ') + ' | ' + cur(v.net) + ' | ' + v.items + ' | ' + cur(v.avg) + ' |\n'; });
  md += '| All shown vendors | ' + r.volumeTotals.placed + ' | | ' + cur(r.volumeTotals.net) + ' | ' + r.volumeTotals.items + ' | ' + cur(r.volumeTotals.avg) + ' |\n\n';
  md += '**Report 2, Peak Demand**: peak hour(s): ' + (r.peak.peakHours.length ? r.peak.peakHours.map(hh).join(', ') + ' (' + r.peak.peakCount + ' each)' : 'none') + '; peak weekday(s): ' + (r.peak.peakWeekdays.length ? r.peak.peakWeekdays.map((i) => wdNames[i]).join(', ') + ' (' + r.peak.peakWeekdayCount + ' each)' : 'none') + '.\nHours with orders: ' + (r.peak.hours.map((c, h) => (c ? hh(h) + '=' + c : '')).filter(Boolean).join(', ') || 'none') + '. Weekdays: ' + (r.peak.weekdays.map((c, i) => (c ? wdNames[i] + '=' + c : '')).filter(Boolean).join(', ') || 'none') + '. Days: ' + (Object.keys(r.peak.days).sort().map((d) => d + '=' + r.peak.days[d]).join(', ') || 'none') + '.\nPer-vendor peak hour: ' + r.peak.perVendor.map((p) => p.vendor + ': ' + (p.peakHours.length ? p.peakHours.map(hh).join('/') + ' (' + p.count + ')' : 'none')).join('; ') + '.\n\n';
  const u = r.usage; md += '**Report 3, System Usage**: total orders ' + u.total + '; distinct students ' + u.students + '; orders per student ' + (u.perStudent === null ? 'n/a' : u.perStudent) + '; by status ' + STATUSES.map((s) => s + '=' + u.byStatus[s]).join(', ') + '; transitions ' + u.transitions + '; deducted ' + cur(u.deducted) + '; refunded ' + cur(u.refunded) + '; net ' + cur(u.net) + '; vendors with orders ' + u.vendorsWithOrders + '; first ' + (u.first || 'n/a') + '; last ' + (u.last || 'n/a') + '.\n';
});
md += '\nAccounts on record after loading: ' + (3 + F.accounts.length) + ' (Students ' + (1 + F.accounts.filter((a) => a.role === 'Student').length) + ', Vendors ' + (1 + F.accounts.filter((a) => a.role === 'Vendor').length) + ', Administrator 1); vendors on record: ' + vendors.length + '.\n';
md += '\n## 3. Validation cases (expected behavior, no figures)\n- From after To, e.g. 2026-10-22 to 2026-10-19: refused, message "From date must not be after To date."\n- Malformed or impossible dates (2026-13-01, 2026-02-30, 10/19/2026): refused with the date-format message.\n- Range over 92 days with both dates (2026-01-01 to 2026-12-31): day-by-day series replaced by the 92-day message; the other tables still display.\n';

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'R4_DATASET_AND_EXPECTED_VALUES.md'), md);
fs.writeFileSync(path.join(outDir, 'expected_values.json'), JSON.stringify({ balances: balance, opening, orders, cases: results }, null, 1));
console.log('orders', orders.length, 'cases', results.length, 'balances', JSON.stringify(balance));
