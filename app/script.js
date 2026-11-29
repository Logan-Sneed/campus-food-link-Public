"use strict";

/* =========================================================================
   CampusFoodLink+ Prototype R4 (browser-only prototype)
   Data model: localStorage key campusFoodLinkDB. All authentication and
   authorization below is simulated and enforced only in this client script;
   it is NOT production security. Credentials are literals in this file.
   ========================================================================= */
const DB_KEY = "campusFoodLinkDB";
const ROLE_STUDENT = "Student";
const ROLE_VENDOR = "Vendor";
const ROLE_ADMIN = "Dining Services Administrator";
const STATUS_LIST = ["Order Placed", "Preparing", "Ready for Pickup", "Completed", "Rejected"];
const DEFAULT_VENDOR_ID = 1; // Brick Oven Express

// R4: approved status lifecycle (DEC-20260922-U4-DATA-022). Rejected is
// reachable only from Order Placed, through rejectOrder() (with refund).
const ALLOWED_TRANSITIONS = {
  "Order Placed": ["Preparing", "Rejected"],
  "Preparing": ["Ready for Pickup"],
  "Ready for Pickup": ["Completed"],
  "Completed": [],
  "Rejected": []
};

const ADMIN_ACCOUNT = { account_id: 3, name: "Alex Morgan", email: "admin@campus.edu", password: "placeholder_hash_003", role: ROLE_ADMIN, balance: null };

function buildInitialDatabase() {
  return {
    accounts: [
      { account_id: 1, name: "Maria Chen", email: "maria.chen@campus.edu", password: "placeholder_hash_001", role: ROLE_STUDENT, balance: 50.00 },
      { account_id: 2, name: "Tony Russo", email: "tony.russo@campus.edu", password: "placeholder_hash_002", role: ROLE_VENDOR, balance: null },
      { ...ADMIN_ACCOUNT }
    ],
    vendors: [
      { vendor_id: 1, account_id: 2, business_name: "Brick Oven Express", location: "Student Union, Ground Floor" }
    ],
    menuItems: [
      { menu_item_id: 1, vendor_id: 1, name: "Margherita Pizza Slice", price: 4.50, is_active: true },
      { menu_item_id: 2, vendor_id: 1, name: "Garlic Breadsticks", price: 3.25, is_active: true },
      { menu_item_id: 3, vendor_id: 1, name: "Bottled Water", price: 1.75, is_active: true }
    ],
    orders: [],
    orderItems: [],
    orderStatusHistory: [],
    transactionLog: []
  };
}

function showStorageFailure() {
  // Preserve stored bytes and stop this session; recovery is a deliberate maintainer action.
  document.querySelectorAll("[data-screen]").forEach((screen) => { screen.hidden = true; });
  if (!document.querySelector("#storage-error")) {
    const panel = document.createElement("section");
    panel.id = "storage-error";
    panel.className = "panel";
    panel.setAttribute("role", "alert");
    panel.tabIndex = -1;
    const heading = document.createElement("h1");
    heading.textContent = "Browser data unavailable";
    const message = document.createElement("p");
    message.textContent = "This demonstration cannot load or save its data. Close this tab and follow the local troubleshooting guide before trying again. Existing stored data has not been reset.";
    panel.append(heading, message);
    document.querySelector("main").append(panel);
    panel.focus();
  }
}

function saveDatabase(database) {
  const databaseAsText = JSON.stringify(database);
  try {
    localStorage.setItem(DB_KEY, databaseAsText);
  } catch (error) {
    showStorageFailure();
    throw new Error("Browser data could not be saved.");
  }
}

function loadDatabase() {
  const storedText = localStorage.getItem(DB_KEY);
  if (!storedText) {
    return null;
  }
  const database = JSON.parse(storedText);
  if (!database || !["accounts", "vendors", "menuItems", "orders", "orderItems", "orderStatusHistory", "transactionLog"].every((key) => Array.isArray(database[key]))) {
    throw new Error("Browser data could not be loaded.");
  }
  return database;
}

// Only seeds when nothing is stored yet, so a browser refresh after an order
// has been placed reloads the real persisted state instead of resetting back
// to the starting sample data. A database saved by an earlier build that has
// no Administrator account gets that one account added so the Administrator
// login works; nothing else is changed.
function seedDatabaseIfEmpty() {
  const existingDatabase = loadDatabase();
  if (existingDatabase) {
    if (!existingDatabase.accounts.some((account) => account.role === ROLE_ADMIN)) {
      existingDatabase.accounts.push({ ...ADMIN_ACCOUNT });
      saveDatabase(existingDatabase);
    }
    return existingDatabase;
  }
  const initialDatabase = buildInitialDatabase();
  saveDatabase(initialDatabase);
  return initialDatabase;
}

const campusFoodLinkDB = (() => {
  try {
    return seedDatabaseIfEmpty();
  } catch (error) {
    showStorageFailure();
    return buildInitialDatabase(); // Inaccessible through the blocked interface; never saved over damaged data.
  }
})();

/* =========================================================================
   Lookups
   ========================================================================= */
function getMenuItemById(db, menuItemId) {
  return db.menuItems.find((item) => item.menu_item_id === menuItemId);
}

function getAccountById(db, accountId) {
  return db.accounts.find((account) => account.account_id === accountId);
}

function getAccountByEmail(db, email) {
  return db.accounts.find((account) => account.email === email);
}

function getVendorById(db, vendorId) {
  return db.vendors.find((vendor) => vendor.vendor_id === vendorId);
}

function getVendorForAccount(db, accountId) {
  return db.vendors.find((vendor) => vendor.account_id === accountId);
}

function getNextId(records, idField) {
  if (records.length === 0) {
    return 1;
  }
  return Math.max(...records.map((record) => record[idField])) + 1;
}

function getOrderById(db, orderId) {
  return db.orders.find((order) => order.order_id === orderId);
}

function getLatestOrderForAccount(db, accountId) {
  const accountOrders = db.orders.filter((order) => order.account_id === accountId);
  return accountOrders[accountOrders.length - 1];
}

function getLatestOrderForVendor(db, vendorId) {
  const vendorOrders = db.orders.filter((order) => order.vendor_id === vendorId);
  return vendorOrders[vendorOrders.length - 1];
}

/* =========================================================================
   Student order validation (R3 logic preserved; R4 adds availability)
   ========================================================================= */
function hasAtLeastOneItem(selectedItems) {
  return selectedItems.length > 0;
}

function hasValidQuantities(selectedItems) {
  return selectedItems.every((item) => Number.isInteger(item.quantity) && item.quantity > 0);
}

function hasConsistentVendor(db, vendorId, selectedItems) {
  return selectedItems.every((selectedItem) => {
    const menuItem = getMenuItemById(db, selectedItem.menu_item_id);
    return Boolean(menuItem) && menuItem.vendor_id === vendorId;
  });
}

function hasOnlyAvailableItems(db, selectedItems) {
  return selectedItems.every((selectedItem) => {
    const menuItem = getMenuItemById(db, selectedItem.menu_item_id);
    return Boolean(menuItem) && menuItem.is_active === true;
  });
}

function calculateOrderTotal(db, selectedItems) {
  return selectedItems.reduce((total, selectedItem) => {
    const menuItem = getMenuItemById(db, selectedItem.menu_item_id);
    return total + (menuItem.price * selectedItem.quantity);
  }, 0);
}

// Validation flow: checks run cheapest/most-structural first (empty cart,
// then quantities, then vendor consistency, then availability) before looking
// up Account data, so an invalid cart never reaches the role or balance checks.
function validateStudentOrder(db, accountId, vendorId, selectedItems) {
  if (!hasAtLeastOneItem(selectedItems)) {
    return { canContinue: false, reason: "Order must contain at least one item." };
  }

  if (!hasValidQuantities(selectedItems)) {
    return { canContinue: false, reason: "Each quantity must be a positive whole number." };
  }

  if (!hasConsistentVendor(db, vendorId, selectedItems)) {
    return { canContinue: false, reason: "All selected items must belong to the same vendor." };
  }

  if (!hasOnlyAvailableItems(db, selectedItems)) {
    return { canContinue: false, reason: "One or more selected items are not available." };
  }

  const studentAccount = getAccountById(db, accountId);

  if (!studentAccount || studentAccount.role !== ROLE_STUDENT) {
    return { canContinue: false, reason: "Only Student accounts may place orders." };
  }

  const orderTotal = calculateOrderTotal(db, selectedItems);

  if (orderTotal > studentAccount.balance) {
    return { canContinue: false, reason: "Order total exceeds available balance." };
  }

  return { canContinue: true, reason: "Validation passed.", orderTotal };
}

/* =========================================================================
   Order creation and status changes. Every writer saves once, at the end,
   unless skipSave is true (used only by the demo-data builder).
   ========================================================================= */
// Order processing flow: creates the Order, then its OrderItem rows, then
// deducts the balance, logs the TransactionLog row, and writes the initial
// OrderStatusHistory row -- all before a single save -- per the Unit 4 CRUD
// plan's rule that order creation is one atomic operation.
function createOrder(db, accountId, vendorId, selectedItems, timestampOverride, skipSave) {
  const orderTotal = calculateOrderTotal(db, selectedItems);
  const timestamp = timestampOverride || new Date().toISOString();

  const newOrder = {
    order_id: getNextId(db.orders, "order_id"),
    account_id: accountId,
    vendor_id: vendorId,
    current_status: "Order Placed",
    order_total: orderTotal,
    created_at: timestamp
  };
  db.orders.push(newOrder);

  selectedItems.forEach((selectedItem) => {
    const menuItem = getMenuItemById(db, selectedItem.menu_item_id);
    db.orderItems.push({
      order_id: newOrder.order_id,
      menu_item_id: selectedItem.menu_item_id,
      quantity: selectedItem.quantity,
      price_at_order: menuItem.price
    });
  });

  const studentAccount = getAccountById(db, accountId);
  studentAccount.balance -= orderTotal;

  db.transactionLog.push({
    transaction_id: getNextId(db.transactionLog, "transaction_id"),
    account_id: accountId,
    order_id: newOrder.order_id,
    amount: -orderTotal,
    transaction_type: "Order Deduction",
    created_at: timestamp
  });

  db.orderStatusHistory.push({
    history_id: getNextId(db.orderStatusHistory, "history_id"),
    order_id: newOrder.order_id,
    status: "Order Placed",
    changed_at: timestamp,
    changed_by: accountId
  });

  if (!skipSave) {
    saveDatabase(db);
  }
  return newOrder;
}

// True only when the account is a Vendor account that owns the order's vendor.
function vendorOwnsOrder(db, order, vendorAccountId) {
  const account = getAccountById(db, vendorAccountId);
  if (!order || !account || account.role !== ROLE_VENDOR) {
    return false;
  }
  const vendor = getVendorForAccount(db, vendorAccountId);
  return Boolean(vendor) && vendor.vendor_id === order.vendor_id;
}

// Moves an order one step forward along ALLOWED_TRANSITIONS. Rejected is not
// allowed here; it needs the refund and goes through rejectOrder().
// current_status is overwritten (one current value) while orderStatusHistory
// is append-only. Returns false and writes nothing when any rule fails.
function advanceOrderStatus(db, orderId, newStatus, vendorAccountId, timestampOverride, skipSave) {
  const order = getOrderById(db, orderId);

  if (!order || newStatus === "Rejected") {
    return false;
  }
  if (!vendorOwnsOrder(db, order, vendorAccountId)) {
    return false;
  }
  if (!(ALLOWED_TRANSITIONS[order.current_status] || []).includes(newStatus)) {
    return false;
  }

  order.current_status = newStatus;

  db.orderStatusHistory.push({
    history_id: getNextId(db.orderStatusHistory, "history_id"),
    order_id: order.order_id,
    status: newStatus,
    changed_at: timestampOverride || new Date().toISOString(),
    changed_by: vendorAccountId
  });

  if (!skipSave) {
    saveDatabase(db);
  }
  return true;
}

// R3 name and signature kept so the original TC-011 and TC-012 probes still run.
function beginPreparingOrder(db, orderId, vendorAccountId) {
  return advanceOrderStatus(db, orderId, "Preparing", vendorAccountId);
}

// Rejection with refund, exactly once, in one atomic step (one save).
// Guards (any failure returns false with NO writes): Vendor owns the order;
// status is exactly "Order Placed"; no Order Refund row exists for the order;
// exactly one Order Deduction row exists and it equals minus order_total.
function rejectOrder(db, orderId, vendorAccountId, timestampOverride, skipSave) {
  const order = getOrderById(db, orderId);

  if (!order || order.current_status !== "Order Placed") {
    return false;
  }
  if (!vendorOwnsOrder(db, order, vendorAccountId)) {
    return false;
  }

  const refundRows = db.transactionLog.filter(
    (row) => row.order_id === order.order_id && row.transaction_type === "Order Refund"
  );
  const deductionRows = db.transactionLog.filter(
    (row) => row.order_id === order.order_id && row.transaction_type === "Order Deduction"
  );
  if (refundRows.length !== 0 || deductionRows.length !== 1) {
    return false;
  }

  const deduction = deductionRows[0];
  const refundAmount = -deduction.amount;
  if (Math.round(refundAmount * 100) !== Math.round(order.order_total * 100)) {
    return false;
  }

  const studentAccount = getAccountById(db, order.account_id);
  if (!studentAccount || studentAccount.role !== ROLE_STUDENT || deduction.account_id !== studentAccount.account_id) {
    return false;
  }

  const timestamp = timestampOverride || new Date().toISOString();

  order.current_status = "Rejected";

  db.orderStatusHistory.push({
    history_id: getNextId(db.orderStatusHistory, "history_id"),
    order_id: order.order_id,
    status: "Rejected",
    changed_at: timestamp,
    changed_by: vendorAccountId
  });

  db.transactionLog.push({
    transaction_id: getNextId(db.transactionLog, "transaction_id"),
    account_id: studentAccount.account_id,
    order_id: order.order_id,
    amount: refundAmount,
    transaction_type: "Order Refund",
    created_at: timestamp
  });

  studentAccount.balance = Math.round((studentAccount.balance + refundAmount) * 100) / 100;

  if (!skipSave) {
    saveDatabase(db);
  }
  return true;
}

function getRefundAmountForOrder(db, orderId) {
  return db.transactionLog
    .filter((row) => row.order_id === orderId && row.transaction_type === "Order Refund")
    .reduce((sum, row) => sum + row.amount, 0);
}

/* =========================================================================
   SC03: operational reports. Pure functions over stored records, UTC basis.
   Money is summed in integer cents. See the R4 gap analysis, Section 4.
   ========================================================================= */
const REPORT_FORMULAS = {
  "vendor-volume": [
    "Orders placed = count of orders in range for the vendor, all statuses (Rejected included).",
    "By status = count per current status (sums to Orders placed).",
    "Net order value = sum of order_total over the vendor's non-Rejected orders in range.",
    "Items sold = sum of quantity over those same non-Rejected orders.",
    "Average order value = Net order value / number of non-Rejected orders (n/a if none), rounded half up to the cent.",
    "Cross-check: Net order value = minus the sum of TransactionLog amounts (Order Deduction and Order Refund) linked to the vendor's orders in range."
  ],
  "peak-demand": [
    "Counted at order placement time (Order.created_at, UTC), all statuses including Rejected.",
    "Orders by hour = for each UTC hour 0 to 23, count of orders placed in that hour.",
    "Peak hour(s) = the hour(s) with the highest count (at least 1); ties are all listed.",
    "Orders by weekday = count per UTC weekday; peak weekday(s) by the same rule.",
    "Orders by day = count per UTC date (every date in the range when both dates are given, at most 92 days; otherwise dates that have orders).",
    "Measures when orders were placed only; it does not measure line length or wait time."
  ],
  "system-usage": [
    "Total orders = count of orders in range. Distinct ordering students = distinct account_id in those orders.",
    "Orders per ordering student = Total orders / Distinct ordering students (n/a if none).",
    "Orders by current status = count per status over those orders.",
    "Status transitions recorded = sum over those orders of (OrderStatusHistory rows - 1).",
    "Funds deducted = sum of absolute amounts of Order Deduction rows linked to those orders; Funds refunded = sum of Order Refund amounts; Net funds spent = deducted - refunded.",
    "Vendors with at least one order = distinct vendor_id. Accounts and vendors on record are current totals (not date-filtered).",
    "Not reported because it is not stored: logins, sessions, page or report views, failed submissions, wait or response times."
  ]
};

function toCents(value) {
  return Math.round(value * 100);
}

function parseReportDate(text) {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }
  const parsed = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    return null;
  }
  return parsed.getTime();
}

function validateReportCriteria(criteria) {
  const errors = [];
  const from = criteria.from || "";
  const to = criteria.to || "";
  if (from && parseReportDate(from) === null) {
    errors.push("From date must be a valid date in the form YYYY-MM-DD.");
  }
  if (to && parseReportDate(to) === null) {
    errors.push("To date must be a valid date in the form YYYY-MM-DD.");
  }
  if (errors.length === 0 && from && to && parseReportDate(from) > parseReportDate(to)) {
    errors.push("From date must not be after To date.");
  }
  return errors;
}

function selectOrdersForReport(db, criteria) {
  const fromMs = criteria.from ? parseReportDate(criteria.from) : -Infinity;
  const toMs = criteria.to ? parseReportDate(criteria.to) + 86400000 - 1 : Infinity;
  const vendorId = criteria.vendorId ? Number(criteria.vendorId) : null;
  return db.orders.filter((order) => {
    const createdMs = Date.parse(order.created_at);
    return createdMs >= fromMs && createdMs <= toMs && (vendorId === null || order.vendor_id === vendorId);
  });
}

function peakIndexes(counts) {
  const max = Math.max(...counts);
  if (max < 1) {
    return [];
  }
  const indexes = [];
  counts.forEach((count, index) => {
    if (count === max) {
      indexes.push(index);
    }
  });
  return indexes;
}

function countByStatus(orders) {
  const counts = {};
  STATUS_LIST.forEach((status) => {
    counts[status] = orders.filter((order) => order.current_status === status).length;
  });
  return counts;
}

function computeVendorVolume(db, orders, criteria) {
  const vendorId = criteria.vendorId ? Number(criteria.vendorId) : null;
  const vendorsShown = vendorId === null ? db.vendors : db.vendors.filter((vendor) => vendor.vendor_id === vendorId);

  const rows = vendorsShown.map((vendor) => {
    const vendorOrders = orders.filter((order) => order.vendor_id === vendor.vendor_id);
    const counted = vendorOrders.filter((order) => order.current_status !== "Rejected");
    const countedIds = new Set(counted.map((order) => order.order_id));
    const vendorOrderIds = new Set(vendorOrders.map((order) => order.order_id));
    const netCents = counted.reduce((sum, order) => sum + toCents(order.order_total), 0);
    const itemsSold = db.orderItems
      .filter((item) => countedIds.has(item.order_id))
      .reduce((sum, item) => sum + item.quantity, 0);
    const logCents = db.transactionLog
      .filter((row) => vendorOrderIds.has(row.order_id))
      .reduce((sum, row) => sum + toCents(row.amount), 0);
    return {
      vendor_id: vendor.vendor_id,
      business_name: vendor.business_name,
      ordersPlaced: vendorOrders.length,
      byStatus: countByStatus(vendorOrders),
      countedOrders: counted.length,
      netCents,
      itemsSold,
      avgCents: counted.length ? Math.floor((2 * netCents + counted.length) / (2 * counted.length)) : null,
      reconciles: netCents === -logCents
    };
  });

  const totalCounted = rows.reduce((sum, row) => sum + row.countedOrders, 0);
  const totalNet = rows.reduce((sum, row) => sum + row.netCents, 0);
  const totals = {
    ordersPlaced: rows.reduce((sum, row) => sum + row.ordersPlaced, 0),
    byStatus: countByStatus(orders.filter((order) => rows.some((row) => row.vendor_id === order.vendor_id))),
    countedOrders: totalCounted,
    netCents: totalNet,
    itemsSold: rows.reduce((sum, row) => sum + row.itemsSold, 0),
    avgCents: totalCounted ? Math.floor((2 * totalNet + totalCounted) / (2 * totalCounted)) : null,
    reconciles: rows.every((row) => row.reconciles)
  };
  return { rows, totals };
}

function computePeakDemand(db, orders, criteria) {
  const hours = new Array(24).fill(0);
  const weekdays = new Array(7).fill(0);
  const dayCounts = {};
  orders.forEach((order) => {
    const created = new Date(order.created_at);
    hours[created.getUTCHours()] += 1;
    weekdays[created.getUTCDay()] += 1;
    const dayKey = order.created_at.slice(0, 10);
    dayCounts[dayKey] = (dayCounts[dayKey] || 0) + 1;
  });

  const days = [];
  let dayLimitError = null;
  if (criteria.from && criteria.to) {
    const startMs = parseReportDate(criteria.from);
    const endMs = parseReportDate(criteria.to);
    const spanDays = Math.round((endMs - startMs) / 86400000) + 1;
    if (spanDays > 92) {
      dayLimitError = "The day-by-day series is limited to 92 days; narrow the date range to see it.";
    } else {
      for (let ms = startMs; ms <= endMs; ms += 86400000) {
        const key = new Date(ms).toISOString().slice(0, 10);
        days.push({ date: key, count: dayCounts[key] || 0 });
      }
    }
  } else {
    Object.keys(dayCounts).sort().forEach((key) => days.push({ date: key, count: dayCounts[key] }));
  }

  const vendorId = criteria.vendorId ? Number(criteria.vendorId) : null;
  const vendorsShown = vendorId === null ? db.vendors : db.vendors.filter((vendor) => vendor.vendor_id === vendorId);
  const perVendor = vendorsShown.map((vendor) => {
    const vendorHours = new Array(24).fill(0);
    orders
      .filter((order) => order.vendor_id === vendor.vendor_id)
      .forEach((order) => {
        vendorHours[new Date(order.created_at).getUTCHours()] += 1;
      });
    const peaks = peakIndexes(vendorHours);
    return {
      vendor_id: vendor.vendor_id,
      business_name: vendor.business_name,
      peakHours: peaks,
      peakCount: peaks.length ? vendorHours[peaks[0]] : 0
    };
  });

  const peakHours = peakIndexes(hours);
  const peakWeekdays = peakIndexes(weekdays);
  return {
    hours,
    weekdays,
    days,
    dayLimitError,
    peakHours,
    peakHourCount: peakHours.length ? hours[peakHours[0]] : 0,
    peakWeekdays,
    peakWeekdayCount: peakWeekdays.length ? weekdays[peakWeekdays[0]] : 0,
    perVendor
  };
}

function computeSystemUsage(db, orders) {
  const orderIds = new Set(orders.map((order) => order.order_id));
  const students = new Set(orders.map((order) => order.account_id));
  const transitions = orders.reduce((sum, order) => {
    const rows = db.orderStatusHistory.filter((row) => row.order_id === order.order_id).length;
    return sum + Math.max(0, rows - 1);
  }, 0);
  const deductedCents = db.transactionLog
    .filter((row) => orderIds.has(row.order_id) && row.transaction_type === "Order Deduction")
    .reduce((sum, row) => sum + Math.abs(toCents(row.amount)), 0);
  const refundedCents = db.transactionLog
    .filter((row) => orderIds.has(row.order_id) && row.transaction_type === "Order Refund")
    .reduce((sum, row) => sum + toCents(row.amount), 0);
  const times = orders.map((order) => order.created_at).sort();
  const accountsByRole = {};
  db.accounts.forEach((account) => {
    accountsByRole[account.role] = (accountsByRole[account.role] || 0) + 1;
  });
  return {
    totalOrders: orders.length,
    distinctStudents: students.size,
    ordersPerStudent: students.size ? (orders.length / students.size).toFixed(2) : null,
    byStatus: countByStatus(orders),
    transitions,
    deductedCents,
    refundedCents,
    netCents: deductedCents - refundedCents,
    vendorsWithOrders: new Set(orders.map((order) => order.vendor_id)).size,
    accountsByRole,
    vendorsTotal: db.vendors.length,
    firstOrderAt: times.length ? times[0] : null,
    lastOrderAt: times.length ? times[times.length - 1] : null
  };
}

function computeReports(db, criteria) {
  const errors = validateReportCriteria(criteria);
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  const orders = selectOrdersForReport(db, criteria);
  const volume = computeVendorVolume(db, orders, criteria);
  const usage = computeSystemUsage(db, orders);
  const usageReconciles = usage.netCents === volume.totals.netCents;
  return {
    ok: true,
    criteria: { from: criteria.from || "", to: criteria.to || "", vendorId: criteria.vendorId ? Number(criteria.vendorId) : null },
    orderCount: orders.length,
    volume,
    peak: computePeakDemand(db, orders, criteria),
    usage: { ...usage, reconciles: usageReconciles },
    generatedAt: new Date().toISOString()
  };
}

// Application-layer role check for reports (client-side only, not production security).
function getReportsForAccount(db, accountId, criteria) {
  const account = getAccountById(db, accountId);
  if (!account || account.role !== ROLE_ADMIN) {
    return { ok: false, errors: ["Only the Administrator role may view reports."] };
  }
  return computeReports(db, criteria);
}

/* =========================================================================
   SC03 test data: fixed demo data set, built with the same order-creation
   and status code the application uses. The fixture is plain data so a
   separate script can compute the expected report values independently.
   ========================================================================= */
/* DEMO_FIXTURE_BEGIN */
const DEMO_FIXTURE = {
  accounts: [
    { account_id: 4, name: "Sam Ortiz", email: "vendor2@campus.edu", role: "Vendor", balance: null },
    { account_id: 5, name: "Lee Park", email: "vendor3@campus.edu", role: "Vendor", balance: null },
    { account_id: 6, name: "Riley Shaw", email: "vendor4@campus.edu", role: "Vendor", balance: null },
    { account_id: 7, name: "Jordan Blake", email: "student2@campus.edu", role: "Student", balance: 100.00 },
    { account_id: 8, name: "Casey Rivera", email: "student3@campus.edu", role: "Student", balance: 100.00 },
    { account_id: 9, name: "Taylor Nguyen", email: "student4@campus.edu", role: "Student", balance: 100.00 },
    { account_id: 10, name: "Morgan Lee", email: "student5@campus.edu", role: "Student", balance: 100.00 }
  ],
  vendors: [
    { vendor_id: 2, account_id: 4, business_name: "Campus Grill", location: "Library Plaza" },
    { vendor_id: 3, account_id: 5, business_name: "Green Bowl", location: "Science Building, Lobby" },
    { vendor_id: 4, account_id: 6, business_name: "Quiet Corner Cafe", location: "Residence Hall B" }
  ],
  menuItems: [
    { menu_item_id: 4, vendor_id: 2, name: "Grilled Chicken Sandwich", price: 6.50, is_active: true },
    { menu_item_id: 5, vendor_id: 2, name: "Seasoned Fries", price: 3.00, is_active: true },
    { menu_item_id: 6, vendor_id: 2, name: "Lemonade", price: 2.25, is_active: true },
    { menu_item_id: 7, vendor_id: 2, name: "Veggie Wrap", price: 5.75, is_active: false },
    { menu_item_id: 8, vendor_id: 3, name: "Harvest Salad Bowl", price: 7.25, is_active: true },
    { menu_item_id: 9, vendor_id: 3, name: "Fruit Cup", price: 3.50, is_active: true },
    { menu_item_id: 10, vendor_id: 3, name: "Iced Tea", price: 2.00, is_active: true },
    { menu_item_id: 11, vendor_id: 3, name: "Soup of the Day", price: 4.75, is_active: true },
    { menu_item_id: 12, vendor_id: 4, name: "Drip Coffee", price: 2.50, is_active: true }
  ],
  // student = account_id, vendor = vendor_id, items = [menu_item_id, quantity], at = UTC created_at,
  // path = how far the Vendor takes the order (Rejected = rejected with refund 5 minutes after placement).
  orders: [
    { student: 7, vendor: 1, items: [[1, 2], [2, 1]], at: "2026-10-19T00:00:00.000Z", path: "Completed" },
    { student: 8, vendor: 2, items: [[4, 1], [5, 1]], at: "2026-10-19T09:15:00.000Z", path: "Completed" },
    { student: 9, vendor: 3, items: [[8, 1], [10, 1]], at: "2026-10-19T12:05:30.000Z", path: "Completed" },
    { student: 7, vendor: 1, items: [[3, 2]], at: "2026-10-19T12:45:00.000Z", path: "Completed" },
    { student: 10, vendor: 2, items: [[4, 2]], at: "2026-10-19T12:59:59.999Z", path: "Rejected" },
    { student: 8, vendor: 3, items: [[9, 2], [11, 1]], at: "2026-10-19T13:00:00.000Z", path: "Completed" },
    { student: 1, vendor: 1, items: [[1, 1]], at: "2026-10-19T23:59:59.999Z", path: "Completed" },
    { student: 7, vendor: 2, items: [[6, 2], [5, 2]], at: "2026-10-20T08:30:00.000Z", path: "Completed" },
    { student: 9, vendor: 1, items: [[2, 2]], at: "2026-10-20T12:10:00.000Z", path: "Completed" },
    { student: 10, vendor: 3, items: [[8, 2]], at: "2026-10-20T12:20:00.000Z", path: "Ready for Pickup" },
    { student: 8, vendor: 2, items: [[4, 1]], at: "2026-10-20T12:40:00.000Z", path: "Preparing" },
    { student: 1, vendor: 3, items: [[10, 3]], at: "2026-10-20T12:55:00.000Z", path: "Completed" },
    { student: 7, vendor: 1, items: [[1, 1], [3, 1]], at: "2026-10-20T17:30:00.000Z", path: "Completed" },
    { student: 9, vendor: 2, items: [[5, 1]], at: "2026-10-20T17:45:00.000Z", path: "Rejected" },
    { student: 10, vendor: 1, items: [[2, 1]], at: "2026-10-20T23:00:00.000Z", path: "Order Placed" },
    { student: 8, vendor: 1, items: [[1, 2]], at: "2026-10-21T00:00:00.000Z", path: "Completed" },
    { student: 7, vendor: 3, items: [[9, 1], [10, 1]], at: "2026-10-21T11:59:59.999Z", path: "Completed" },
    { student: 9, vendor: 2, items: [[4, 1], [6, 1]], at: "2026-10-21T12:00:00.000Z", path: "Completed" },
    { student: 1, vendor: 2, items: [[4, 1]], at: "2026-10-21T12:30:00.000Z", path: "Order Placed" },
    { student: 10, vendor: 3, items: [[11, 2]], at: "2026-10-21T12:45:00.000Z", path: "Completed" },
    { student: 8, vendor: 1, items: [[3, 3]], at: "2026-10-21T18:00:00.000Z", path: "Completed" },
    { student: 7, vendor: 2, items: [[5, 2]], at: "2026-10-21T18:30:00.000Z", path: "Completed" },
    { student: 9, vendor: 3, items: [[8, 1]], at: "2026-10-22T07:00:00.000Z", path: "Completed" },
    { student: 10, vendor: 1, items: [[1, 1]], at: "2026-10-22T12:00:00.000Z", path: "Preparing" },
    { student: 8, vendor: 2, items: [[6, 1]], at: "2026-10-22T12:15:00.000Z", path: "Completed" },
    { student: 1, vendor: 1, items: [[2, 1], [3, 1]], at: "2026-10-22T12:30:00.000Z", path: "Rejected" },
    { student: 7, vendor: 3, items: [[10, 2]], at: "2026-10-22T19:00:00.000Z", path: "Completed" },
    { student: 9, vendor: 1, items: [[1, 1]], at: "2026-10-22T19:20:00.000Z", path: "Ready for Pickup" },
    { student: 7, vendor: 2, items: [[6, 1]], at: "2026-10-22T19:45:00.000Z", path: "Completed" }
  ]
};
/* DEMO_FIXTURE_END */

function addMinutes(isoText, minutes) {
  return new Date(Date.parse(isoText) + minutes * 60000).toISOString();
}

// Builds the standard baseline plus the demo set. It throws if any fixture
// order fails the normal validation, so a broken fixture can never load.
function buildDemoDatabase() {
  const db = buildInitialDatabase();
  DEMO_FIXTURE.accounts.forEach((account) => {
    db.accounts.push({ ...account, password: `placeholder_hash_${String(account.account_id).padStart(3, "0")}` });
  });
  DEMO_FIXTURE.vendors.forEach((vendor) => db.vendors.push({ ...vendor }));
  DEMO_FIXTURE.menuItems.forEach((item) => db.menuItems.push({ ...item }));

  DEMO_FIXTURE.orders.forEach((spec, index) => {
    const selectedItems = spec.items.map(([menu_item_id, quantity]) => ({ menu_item_id, quantity }));
    const verdict = validateStudentOrder(db, spec.student, spec.vendor, selectedItems);
    if (!verdict.canContinue) {
      throw new Error(`Demo fixture order ${index + 1} is invalid: ${verdict.reason}`);
    }
    const order = createOrder(db, spec.student, spec.vendor, selectedItems, spec.at, true);
    const vendorAccountId = getVendorById(db, spec.vendor).account_id;
    const steps = { "Order Placed": [], "Preparing": ["Preparing"], "Ready for Pickup": ["Preparing", "Ready for Pickup"], "Completed": ["Preparing", "Ready for Pickup", "Completed"] };
    if (spec.path === "Rejected") {
      if (!rejectOrder(db, order.order_id, vendorAccountId, addMinutes(spec.at, 5), true)) {
        throw new Error(`Demo fixture order ${index + 1} could not be rejected.`);
      }
    } else {
      steps[spec.path].forEach((status, stepIndex) => {
        if (!advanceOrderStatus(db, order.order_id, status, vendorAccountId, addMinutes(spec.at, 5 * (stepIndex + 1)), true)) {
          throw new Error(`Demo fixture order ${index + 1} could not move to ${status}.`);
        }
      });
    }
  });
  return db;
}

// Replaces ALL data in place (the database object other code holds is kept).
// Only an Administrator account may call it; the screen adds the warning and
// the explicit confirmation before calling.
function loadDemoData(accountId) {
  const account = getAccountById(campusFoodLinkDB, accountId);
  if (!account || account.role !== ROLE_ADMIN) {
    return { ok: false, reason: "Only the Administrator role may load demo data." };
  }
  const demo = buildDemoDatabase();
  Object.keys(campusFoodLinkDB).forEach((key) => {
    delete campusFoodLinkDB[key];
  });
  Object.assign(campusFoodLinkDB, demo);
  saveDatabase(campusFoodLinkDB);
  return { ok: true, orders: demo.orders.length, vendors: demo.vendors.length, accounts: demo.accounts.length };
}

/* =========================================================================
   Simulated login (literals; not real authentication)
   ========================================================================= */
const SIMULATED_CREDENTIALS = {
  "maria.chen@campus.edu": "student",
  "tony.russo@campus.edu": "vendor",
  "admin@campus.edu": "admin",
  "student2@campus.edu": "student",
  "student3@campus.edu": "student",
  "student4@campus.edu": "student",
  "student5@campus.edu": "student",
  "vendor2@campus.edu": "vendor",
  "vendor3@campus.edu": "vendor",
  "vendor4@campus.edu": "vendor"
};

/* =========================================================================
   UI state and element references
   ========================================================================= */
const state = {
  activeRole: null,          // "student" | "vendor" | "admin"
  activeAccountId: null,
  activeOrderId: null,
  selectedOrderId: null,     // order chosen from My Orders / Incoming orders
  selectedVendorId: DEFAULT_VENDOR_ID,
  cartVendorId: null,
  cart: {},                  // menu_item_id -> quantity (one vendor per cart)
  report: null,
  reportLabels: null
};

const screens = [...document.querySelectorAll("[data-screen]")];
const loginForm = document.querySelector("#login-form");
const loginMessage = document.querySelector("#login-message");
const cartMessage = document.querySelector("#cart-message");
const cartCount = document.querySelector("#cart-count");
const reviewItems = document.querySelector("#review-items");
const reviewTotal = document.querySelector("#review-total");
const reviewMessage = document.querySelector("#review-message");
const submitOrderButton = document.querySelector("#submit-order");
const studentStatus = document.querySelector("#student-status");
const vendorStatus = document.querySelector("#vendor-status");
const vendorMessage = document.querySelector("#vendor-message");
const beginPreparingButton = document.querySelector("#begin-preparing");
const rejectOrderButton = document.querySelector("#reject-order");
const markReadyButton = document.querySelector("#mark-ready");
const markCompletedButton = document.querySelector("#mark-completed");

function formatCurrency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(value);
}

function formatCents(cents) {
  return cents === null || cents === undefined ? "n/a" : formatCurrency(cents / 100);
}

function makeElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== null) {
    element.textContent = text;
  }
  if (className) {
    element.className = className;
  }
  return element;
}

function makeTable(caption, headers, rows) {
  const wrapper = makeElement("div", null, "table-scroll");
  // R4.1 (DEF-R4-02): tables with more than three columns stack into one card per row on narrow screens;
  // every cell carries its column name in data-label so no data is hidden.
  const table = makeElement("table", null, headers.length > 3 ? "data-table stack-mobile" : "data-table");
  table.append(makeElement("caption", caption));
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  headers.forEach((header) => headRow.append(makeElement("th", header)));
  head.append(headRow);
  const body = document.createElement("tbody");
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    row.forEach((value, index) => {
      const cell = makeElement("td", value);
      cell.dataset.label = headers[index];
      tr.append(cell);
    });
    body.append(tr);
  });
  table.append(head, body);
  wrapper.append(table);
  return wrapper;
}

/* =========================================================================
   Cart (one vendor per cart)
   ========================================================================= */
function getCartSummary() {
  return Object.entries(state.cart).reduce(
    (summary, [itemId, quantity]) => {
      if (quantity > 0) {
        const item = getMenuItemById(campusFoodLinkDB, Number(itemId));
        summary.quantity += quantity;
        summary.total += item.price * quantity;
        summary.items.push({ name: item.name, price: item.price, quantity });
      }
      return summary;
    },
    { items: [], quantity: 0, total: 0 }
  );
}

function buildSelectedItemsFromCart(cart) {
  return Object.entries(cart)
    .filter(([, quantity]) => quantity > 0)
    .map(([itemId, quantity]) => ({ menu_item_id: Number(itemId), quantity }));
}

function updateCartCount() {
  cartCount.textContent = `(${getCartSummary().quantity})`;
}

// ISS-U8-02: the cart belongs to one order attempt in one session, so it is
// emptied after a successful submission and on sign-out (not on a failed one).
function clearCart() {
  state.cart = {};
  state.cartVendorId = null;
  updateCartCount();
  cartMessage.textContent = "";
}

function cartHasItems() {
  return Object.values(state.cart).some((quantity) => quantity > 0);
}

/* =========================================================================
   Rendering
   ========================================================================= */
function renderBalance() {
  if (!state.activeAccountId) {
    return;
  }

  const account = getAccountById(campusFoodLinkDB, state.activeAccountId);
  if (account.role !== ROLE_STUDENT) {
    return;
  }
  document.querySelectorAll(".balance-card strong").forEach((balanceDisplay) => {
    balanceDisplay.textContent = formatCurrency(account.balance);
  });
}

function renderStudentHeaders() {
  const account = getAccountById(campusFoodLinkDB, state.activeAccountId);
  if (!account) {
    return;
  }
  document.querySelector("#menu-eyebrow").textContent = `Student: ${account.name}`;
  document.querySelector("#review-eyebrow").textContent = account.name;
  document.querySelector("#status-eyebrow").textContent = `Student: ${account.name}`;
  document.querySelector("#orders-eyebrow").textContent = `Student: ${account.name}`;
  document.querySelector("#vendors-eyebrow").textContent = `Student: ${account.name}`;
}

function renderMenu() {
  const vendor = getVendorById(campusFoodLinkDB, state.selectedVendorId) || campusFoodLinkDB.vendors[0];
  document.querySelector("#menu-title").textContent = vendor.business_name;
  document.querySelector("#menu-vendor-location").textContent = vendor.location;
  document.querySelector("#review-vendor").textContent = vendor.business_name;

  const list = document.querySelector("#menu-list");
  list.replaceChildren();
  campusFoodLinkDB.menuItems
    .filter((item) => item.vendor_id === vendor.vendor_id)
    .forEach((item) => {
      const article = makeElement("article", null, "menu-item");
      const info = document.createElement("div");
      info.append(makeElement("h2", item.name), makeElement("p", item.is_active ? formatCurrency(item.price) : `${formatCurrency(item.price)} (unavailable)`));
      const button = makeElement("button", item.is_active ? "Add to Order" : "Unavailable", "button secondary");
      button.type = "button";
      button.dataset.addItem = String(item.menu_item_id);
      button.disabled = !item.is_active;
      article.append(info, button);
      list.append(article);
    });
}

function renderVendorList() {
  const list = document.querySelector("#vendor-list");
  list.replaceChildren();
  campusFoodLinkDB.vendors.forEach((vendor) => {
    const article = makeElement("article", null, "menu-item");
    const info = document.createElement("div");
    info.append(makeElement("h2", vendor.business_name), makeElement("p", vendor.location));
    const button = makeElement("button", "View Menu", "button secondary");
    button.type = "button";
    button.dataset.selectVendor = String(vendor.vendor_id);
    article.append(info, button);
    list.append(article);
  });
}

function renderReview() {
  const summary = getCartSummary();
  reviewItems.replaceChildren();

  if (summary.items.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "empty-order";
    emptyMessage.textContent = "No items have been added to the order.";
    reviewItems.append(emptyMessage);
  } else {
    summary.items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "order-row";
      row.setAttribute("role", "row");

      const values = [
        item.name,
        String(item.quantity),
        formatCurrency(item.price),
        formatCurrency(item.price * item.quantity)
      ];

      values.forEach((value) => {
        const cell = document.createElement("span");
        cell.setAttribute("role", "cell");
        cell.textContent = value;
        row.append(cell);
      });

      reviewItems.append(row);
    });
  }

  reviewTotal.textContent = formatCurrency(summary.total);
  submitOrderButton.disabled = summary.items.length === 0;
  document.querySelector("#clear-cart").disabled = summary.items.length === 0;
  reviewMessage.textContent = summary.items.length === 0
    ? "Add items from the menu before submitting the order."
    : "";
}

// ISS-U8-01: the status cards read the persisted order, not static HTML.
function renderStudentOrderCard(order) {
  const orderIdDisplay = document.querySelector("#student-order-id");
  const orderTotalDisplay = document.querySelector("#student-order-total");
  const vendorDisplay = document.querySelector("#student-order-vendor");
  const refundNote = document.querySelector("#student-refund-note");

  if (!order) {
    orderIdDisplay.textContent = "--";
    orderTotalDisplay.textContent = formatCurrency(0);
    refundNote.textContent = "";
    return;
  }

  orderIdDisplay.textContent = `#${order.order_id}`;
  orderTotalDisplay.textContent = formatCurrency(order.order_total);
  vendorDisplay.textContent = getVendorById(campusFoodLinkDB, order.vendor_id).business_name;
  refundNote.textContent = order.current_status === "Rejected"
    ? `This order was rejected by the vendor. Refunded ${formatCurrency(getRefundAmountForOrder(campusFoodLinkDB, order.order_id))}.`
    : "";
}

function renderVendorOrderCard(order) {
  const orderIdDisplay = document.querySelector("#vendor-order-id");
  const studentDisplay = document.querySelector("#vendor-order-student");
  const orderTotalDisplay = document.querySelector("#vendor-order-total");
  const itemSummaryList = document.querySelector("#vendor-item-summary");

  if (!order) {
    orderIdDisplay.textContent = "--";
    studentDisplay.textContent = "--";
    orderTotalDisplay.textContent = formatCurrency(0);
    itemSummaryList.replaceChildren();
    return;
  }

  orderIdDisplay.textContent = `#${order.order_id}`;
  studentDisplay.textContent = getAccountById(campusFoodLinkDB, order.account_id).name;
  orderTotalDisplay.textContent = formatCurrency(order.order_total);

  const orderItemsForOrder = campusFoodLinkDB.orderItems.filter(
    (orderItem) => orderItem.order_id === order.order_id
  );

  itemSummaryList.replaceChildren();

  orderItemsForOrder.forEach((orderItem) => {
    const menuItem = getMenuItemById(campusFoodLinkDB, orderItem.menu_item_id);
    const lineItem = document.createElement("li");

    const nameSpan = document.createElement("span");
    nameSpan.textContent = `${orderItem.quantity} x ${menuItem.name}`;

    const priceSpan = document.createElement("span");
    priceSpan.textContent = formatCurrency(orderItem.price_at_order * orderItem.quantity);

    lineItem.append(nameSpan, priceSpan);
    itemSummaryList.append(lineItem);
  });
}

function renderOrderList(containerSelector, orders, columnsBuilder, headers, viewAttribute) {
  const container = document.querySelector(containerSelector);
  container.replaceChildren();
  if (orders.length === 0) {
    container.append(makeElement("p", "No orders yet.", "empty-order"));
    return;
  }
  const wrapper = makeElement("div", null, "table-scroll");
  const table = makeElement("table", null, "data-table stack-mobile"); // R4.1 (DEF-R4-02): stacks on narrow screens
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  headers.concat(["Action"]).forEach((header) => headRow.append(makeElement("th", header)));
  head.append(headRow);
  const body = document.createElement("tbody");
  orders.forEach((order) => {
    const tr = document.createElement("tr");
    columnsBuilder(order).forEach((value, index) => {
      const cell = makeElement("td", value);
      cell.dataset.label = headers[index];
      tr.append(cell);
    });
    const actionCell = document.createElement("td");
    actionCell.dataset.label = "Action";
    const button = makeElement("button", "View", "table-button");
    button.type = "button";
    button.dataset[viewAttribute] = String(order.order_id);
    button.setAttribute("aria-label", `View order ${order.order_id}`);
    actionCell.append(button);
    tr.append(actionCell);
    body.append(tr);
  });
  table.append(head, body);
  wrapper.append(table);
  container.append(wrapper);
}

function renderStudentOrders() {
  const orders = campusFoodLinkDB.orders
    .filter((order) => order.account_id === state.activeAccountId)
    .slice()
    .reverse();
  renderOrderList(
    "#orders-list",
    orders,
    (order) => [
      `#${order.order_id}`,
      getVendorById(campusFoodLinkDB, order.vendor_id).business_name,
      formatCurrency(order.order_total),
      order.current_status,
      order.created_at
    ],
    ["Order", "Vendor", "Total", "Status", "Placed (UTC)"],
    "viewOrder"
  );
}

function renderVendorOrders() {
  const vendor = getVendorForAccount(campusFoodLinkDB, state.activeAccountId);
  const orders = vendor
    ? campusFoodLinkDB.orders.filter((order) => order.vendor_id === vendor.vendor_id).slice().reverse()
    : [];
  renderOrderList(
    "#vendor-orders-list",
    orders,
    (order) => [
      `#${order.order_id}`,
      getAccountById(campusFoodLinkDB, order.account_id).name,
      formatCurrency(order.order_total),
      order.current_status,
      order.created_at
    ],
    ["Order", "Student", "Total", "Status", "Placed (UTC)"],
    "vendorView"
  );
}

function getCurrentOrderForRole() {
  if (state.activeRole === "student") {
    const selected = state.selectedOrderId && getOrderById(campusFoodLinkDB, state.selectedOrderId);
    if (selected && selected.account_id === state.activeAccountId) {
      return selected;
    }
    return getLatestOrderForAccount(campusFoodLinkDB, state.activeAccountId);
  }
  if (state.activeRole === "vendor") {
    const vendor = getVendorForAccount(campusFoodLinkDB, state.activeAccountId);
    if (!vendor) {
      return undefined;
    }
    const selected = state.selectedOrderId && getOrderById(campusFoodLinkDB, state.selectedOrderId);
    if (selected && selected.vendor_id === vendor.vendor_id) {
      return selected;
    }
    return getLatestOrderForVendor(campusFoodLinkDB, vendor.vendor_id);
  }
  return undefined;
}

// Reads the persisted order (not in-memory state) and enables only the
// Vendor actions the approved transition table allows for its status.
function renderStatus() {
  const currentOrder = getCurrentOrderForRole();

  if (state.activeRole === "student") {
    renderStudentOrderCard(currentOrder);
  } else if (state.activeRole === "vendor") {
    const vendor = getVendorForAccount(campusFoodLinkDB, state.activeAccountId);
    document.querySelector("#vendor-business").textContent = vendor ? vendor.business_name : "";
    // R4.1 (DEF-R4-01): show the signed-in Vendor account's own name, not a fixed one.
    document.querySelector("#vendor-eyebrow").textContent = `Vendor user: ${getAccountById(campusFoodLinkDB, state.activeAccountId).name}`;
    renderVendorOrderCard(currentOrder);
    renderVendorOrders();
  }

  state.activeOrderId = currentOrder ? currentOrder.order_id : null;

  const currentStatusText = currentOrder ? currentOrder.current_status : "No order placed yet.";
  studentStatus.textContent = currentStatusText;
  vendorStatus.textContent = currentStatusText;

  const status = currentOrder ? currentOrder.current_status : null;
  beginPreparingButton.disabled = status !== "Order Placed";
  rejectOrderButton.disabled = status !== "Order Placed";
  markReadyButton.disabled = status !== "Preparing";
  markCompletedButton.disabled = status !== "Ready for Pickup";
}

/* =========================================================================
   Navigation and role guards (client-side only; not production security)
   ========================================================================= */
function isAllowedDestination(destination) {
  if (destination === "login") {
    return true;
  }

  if (state.activeRole === "student") {
    return ["menu", "review", "status", "orders", "vendors"].includes(destination);
  }
  if (state.activeRole === "vendor") {
    return destination === "vendor";
  }
  return state.activeRole === "admin" && destination === "admin";
}

function showScreen(screenName) {
  if (!isAllowedDestination(screenName)) {
    return;
  }

  screens.forEach((screen) => {
    screen.hidden = screen.dataset.screen !== screenName;
  });

  renderBalance();

  if (state.activeRole === "student") {
    renderStudentHeaders();
  }
  if (screenName === "menu") {
    renderMenu();
  }
  if (screenName === "vendors") {
    renderVendorList();
  }
  if (screenName === "orders") {
    renderStudentOrders();
  }
  if (screenName === "review") {
    renderMenu();
    renderReview();
  }
  if (screenName === "status" || screenName === "vendor") {
    renderStatus();
  }
  if (screenName === "admin") {
    renderAdminScreen();
  }

  const visibleHeading = document.querySelector(`[data-screen="${screenName}"] h1`);
  visibleHeading?.focus?.();
  window.scrollTo(0, 0);
}

/* =========================================================================
   Administrator screen (reports, follow-up decision, demo data)
   ========================================================================= */
function renderAdminScreen() {
  const account = getAccountById(campusFoodLinkDB, state.activeAccountId);
  document.querySelector("#admin-eyebrow").textContent = `Administrator: ${account.name}`;
  const vendorSelect = document.querySelector("#report-vendor");
  const previous = vendorSelect.value;
  vendorSelect.replaceChildren();
  const allOption = makeElement("option", "All vendors");
  allOption.value = "";
  vendorSelect.append(allOption);
  campusFoodLinkDB.vendors.forEach((vendor) => {
    const option = makeElement("option", vendor.business_name);
    option.value = String(vendor.vendor_id);
    vendorSelect.append(option);
  });
  vendorSelect.value = [...vendorSelect.options].some((option) => option.value === previous) ? previous : "";
}

function describeRange(criteria) {
  if (!criteria.from && !criteria.to) {
    return "All dates";
  }
  return `${criteria.from || "earliest"} to ${criteria.to || "latest"} (UTC, inclusive)`;
}

const REPORT_TITLES = {
  "vendor-volume": "Vendor Order Volume",
  "peak-demand": "Peak Demand",
  "system-usage": "System Usage"
};

function hourLabel(hour) {
  return `${String(hour).padStart(2, "0")}:00-${String(hour).padStart(2, "0")}:59 UTC`;
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function renderReportOutput(reportType, result) {
  const output = document.querySelector("#report-output");
  output.replaceChildren();

  const context = makeElement("div", null, "report-context");
  context.setAttribute("role", "region");
  context.setAttribute("aria-label", "Report criteria and context");
  context.append(makeElement("strong", `${REPORT_TITLES[reportType]}: criteria and context`));
  const list = document.createElement("ul");
  [
    `Date range: ${describeRange(result.criteria)}`,
    `Vendor filter: ${result.criteria.vendorId ? getVendorById(campusFoodLinkDB, result.criteria.vendorId).business_name : "All vendors"}`,
    "Time basis: UTC (order placement time, Order.created_at)",
    `Orders included: ${result.orderCount}`,
    `Data as of: ${result.generatedAt} (UTC)`
  ].forEach((line) => list.append(makeElement("li", line)));
  context.append(list);
  context.append(makeElement("strong", "Formulas"));
  const formulaList = document.createElement("ul");
  REPORT_FORMULAS[reportType].forEach((line) => formulaList.append(makeElement("li", line)));
  context.append(formulaList);
  output.append(context);

  if (result.orderCount === 0) {
    output.append(makeElement("p", "No orders in the selected range.", "form-message"));
  }

  if (reportType === "vendor-volume") {
    const statusHeaders = STATUS_LIST;
    const rows = result.volume.rows.map((row) => [
      row.business_name,
      String(row.ordersPlaced),
      ...statusHeaders.map((status) => String(row.byStatus[status])),
      formatCents(row.netCents),
      String(row.itemsSold),
      formatCents(row.avgCents),
      row.reconciles ? "yes" : "NO"
    ]);
    const totals = result.volume.totals;
    rows.push([
      "All shown vendors",
      String(totals.ordersPlaced),
      ...statusHeaders.map((status) => String(totals.byStatus[status])),
      formatCents(totals.netCents),
      String(totals.itemsSold),
      formatCents(totals.avgCents),
      totals.reconciles ? "yes" : "NO"
    ]);
    output.append(makeTable(
      "Vendor order volume (vendor-by-vendor comparison)",
      ["Vendor", "Orders placed", ...statusHeaders, "Net order value", "Items sold", "Average order value", "Reconciles with transaction log"],
      rows
    ));
  }

  if (reportType === "peak-demand") {
    const peak = result.peak;
    output.append(makeElement(
      "p",
      peak.peakHours.length
        ? `Peak hour(s): ${peak.peakHours.map(hourLabel).join("; ")} with ${peak.peakHourCount} order(s) each.`
        : "Peak hour(s): none (no orders in the selected range).",
      "form-message"
    ));
    output.append(makeElement(
      "p",
      peak.peakWeekdays.length
        ? `Peak weekday(s): ${peak.peakWeekdays.map((index) => WEEKDAY_NAMES[index]).join("; ")} with ${peak.peakWeekdayCount} order(s) each.`
        : "Peak weekday(s): none (no orders in the selected range).",
      "form-message"
    ));
    output.append(makeTable("Orders by hour of day (UTC)", ["Hour (UTC)", "Orders"], peak.hours.map((count, hour) => [hourLabel(hour), String(count)])));
    output.append(makeTable("Orders by weekday (UTC)", ["Weekday", "Orders"], peak.weekdays.map((count, index) => [WEEKDAY_NAMES[index], String(count)])));
    if (peak.dayLimitError) {
      output.append(makeElement("p", peak.dayLimitError, "form-message"));
    } else {
      output.append(makeTable("Orders by day (UTC)", ["Date", "Orders"], peak.days.map((day) => [day.date, String(day.count)])));
    }
    output.append(makeTable(
      "Peak hour per vendor (comparison)",
      ["Vendor", "Peak hour(s) (UTC)", "Orders in peak hour"],
      peak.perVendor.map((row) => [row.business_name, row.peakHours.length ? row.peakHours.map(hourLabel).join("; ") : "none", String(row.peakCount)])
    ));
  }

  if (reportType === "system-usage") {
    const usage = result.usage;
    const rows = [
      ["Total orders", String(usage.totalOrders)],
      ["Distinct ordering students", String(usage.distinctStudents)],
      ["Orders per ordering student", usage.ordersPerStudent === null ? "n/a" : usage.ordersPerStudent],
      ...STATUS_LIST.map((status) => [`Orders with status ${status}`, String(usage.byStatus[status])]),
      ["Status transitions recorded", String(usage.transitions)],
      ["Funds deducted", formatCents(usage.deductedCents)],
      ["Funds refunded", formatCents(usage.refundedCents)],
      ["Net funds spent", formatCents(usage.netCents)],
      ["Net funds spent equals Net order value (Vendor Order Volume)", usage.reconciles ? "yes" : "NO"],
      ["Vendors with at least one order", String(usage.vendorsWithOrders)],
      ["Vendors on record (as of now)", String(usage.vendorsTotal)],
      ...Object.keys(usage.accountsByRole).sort().map((role) => [`Accounts on record, ${role} (as of now)`, String(usage.accountsByRole[role])]),
      ["First order placed (UTC)", usage.firstOrderAt || "n/a"],
      ["Last order placed (UTC)", usage.lastOrderAt || "n/a"]
    ];
    output.append(makeTable("System usage (from stored records only)", ["Metric", "Value"], rows));
  }

  state.report = { type: reportType, result };
  const panel = document.querySelector("#followup-panel");
  panel.hidden = false;
  document.querySelector("#followup-none").checked = false;
  document.querySelector("#followup-needed").checked = false;
  document.querySelector("#followup-area-field").hidden = true;
  document.querySelector("#review-outcome").textContent = "";

  const areaSelect = document.querySelector("#followup-area");
  areaSelect.replaceChildren();
  const placeholder = makeElement("option", "Select an area...");
  placeholder.value = "";
  areaSelect.append(placeholder);
  [
    ...campusFoodLinkDB.vendors.map((vendor) => `Vendor: ${vendor.business_name}`),
    `Time period: ${describeRange(result.criteria)}`,
    "Metric: Vendor order volume",
    "Metric: Peak demand",
    "Metric: System usage"
  ].forEach((label) => {
    const option = makeElement("option", label);
    option.value = label;
    areaSelect.append(option);
  });
}

document.querySelector("#report-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const message = document.querySelector("#report-message");
  message.textContent = "";
  const criteria = {
    from: document.querySelector("#report-from").value.trim(),
    to: document.querySelector("#report-to").value.trim(),
    vendorId: document.querySelector("#report-vendor").value
  };
  const reportType = document.querySelector("#report-type").value;
  const result = getReportsForAccount(campusFoodLinkDB, state.activeAccountId, criteria);
  if (!result.ok) {
    message.textContent = result.errors.join(" ");
    document.querySelector("#report-output").replaceChildren();
    document.querySelector("#followup-panel").hidden = true;
    state.report = null;
    return;
  }
  renderReportOutput(reportType, result);
});

document.querySelectorAll("input[name=followup]").forEach((radio) => {
  radio.addEventListener("change", () => {
    document.querySelector("#followup-area-field").hidden = !document.querySelector("#followup-needed").checked;
    document.querySelector("#review-outcome").textContent = "";
  });
});

// The follow-up decision is shown on screen only. Nothing is written to storage.
document.querySelector("#complete-review").addEventListener("click", () => {
  const outcome = document.querySelector("#review-outcome");
  if (!state.report) {
    outcome.textContent = "Show a report before completing a review.";
    return;
  }
  const needed = document.querySelector("#followup-needed").checked;
  const none = document.querySelector("#followup-none").checked;
  if (!needed && !none) {
    outcome.textContent = "Choose whether follow-up is needed.";
    return;
  }
  const area = document.querySelector("#followup-area").value;
  if (needed && !area) {
    outcome.textContent = "Choose the area requiring further investigation.";
    return;
  }
  const criteria = state.report.result.criteria;
  outcome.textContent = needed
    ? `Review complete: ${REPORT_TITLES[state.report.type]} (${describeRange(criteria)}). Follow-up needed: ${area}. This decision is shown on screen only and is not saved.`
    : `Review complete: ${REPORT_TITLES[state.report.type]} (${describeRange(criteria)}). No follow-up needed. This decision is shown on screen only and is not saved.`;
});

/* ----- Demo data controls (explicit warning and confirmation) ----- */
document.querySelector("#demo-open").addEventListener("click", () => {
  const db = campusFoodLinkDB;
  document.querySelector("#demo-warning-text").textContent =
    `Warning: this deletes ALL current prototype data (${db.orders.length} order(s), ${db.transactionLog.length} transaction(s), ${db.accounts.length} account(s), ${db.vendors.length} vendor(s)) and replaces it with the demo data set. It cannot be undone.`;
  document.querySelector("#demo-confirm").checked = false;
  document.querySelector("#demo-load").disabled = true;
  document.querySelector("#demo-warning").hidden = false;
  document.querySelector("#demo-message").textContent = "";
});

document.querySelector("#demo-confirm").addEventListener("change", (event) => {
  document.querySelector("#demo-load").disabled = !event.target.checked;
});

document.querySelector("#demo-cancel").addEventListener("click", () => {
  document.querySelector("#demo-warning").hidden = true;
  document.querySelector("#demo-message").textContent = "Demo data was not loaded; current data is unchanged.";
  document.querySelector("#demo-open").focus();
});

document.querySelector("#demo-load").addEventListener("click", () => {
  if (!document.querySelector("#demo-confirm").checked) {
    return;
  }
  const result = loadDemoData(state.activeAccountId);
  document.querySelector("#demo-warning").hidden = true;
  if (!result.ok) {
    document.querySelector("#demo-message").textContent = result.reason;
    return;
  }
  document.querySelector("#demo-message").textContent =
    `Demo data loaded (TEST DATA): ${result.orders} orders, ${result.vendors} vendors and ${result.accounts} accounts in total.`;
  document.querySelector("#report-output").replaceChildren();
  document.querySelector("#followup-panel").hidden = true;
  state.report = null;
  renderAdminScreen();
  document.querySelector("#report-type").focus();
});

/* =========================================================================
   Login, navigation and action handlers
   ========================================================================= */
loginForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const username = loginForm.username.value.trim().toLowerCase();
  const password = loginForm.password.value;
  const expectedPassword = Object.prototype.hasOwnProperty.call(SIMULATED_CREDENTIALS, username)
    ? SIMULATED_CREDENTIALS[username]
    : null;
  const matchedAccount = expectedPassword !== null && password === expectedPassword
    ? getAccountByEmail(campusFoodLinkDB, username)
    : null;

  if (!matchedAccount) {
    loginMessage.textContent = "Use one of the simulated accounts shown below.";
    return;
  }

  state.activeAccountId = matchedAccount.account_id;
  state.selectedOrderId = null;
  state.report = null;
  loginMessage.textContent = "";

  if (matchedAccount.role === ROLE_STUDENT) {
    state.activeRole = "student";
    state.selectedVendorId = DEFAULT_VENDOR_ID;
    showScreen("menu");
  } else if (matchedAccount.role === ROLE_VENDOR) {
    state.activeRole = "vendor";
    vendorMessage.textContent = ""; // ISS-U8-03: a new Vendor session starts without a stale confirmation
    showScreen("vendor");
  } else {
    state.activeRole = "admin";
    showScreen("admin");
  }
});

function selectVendorForStudent(vendorId) {
  const message = document.querySelector("#vendor-select-message");
  if (cartHasItems() && state.cartVendorId !== vendorId) {
    message.textContent = "Submit or clear your current order before choosing another vendor.";
    return false;
  }
  state.selectedVendorId = vendorId;
  message.textContent = "";
  showScreen("menu");
  return true;
}

document.addEventListener("click", (event) => {
  const addButton = event.target.closest("[data-add-item]");
  if (addButton) {
    const itemId = Number(addButton.dataset.addItem);
    const menuItem = getMenuItemById(campusFoodLinkDB, itemId);
    if (!menuItem || !menuItem.is_active) {
      cartMessage.textContent = "That item is not available.";
      return;
    }
    state.cart[itemId] = (state.cart[itemId] || 0) + 1;
    state.cartVendorId = menuItem.vendor_id;
    updateCartCount();
    cartMessage.textContent = `${menuItem.name} added to the order.`;
    return;
  }

  const selectVendorButton = event.target.closest("[data-select-vendor]");
  if (selectVendorButton) {
    selectVendorForStudent(Number(selectVendorButton.dataset.selectVendor));
    return;
  }

  const viewOrderButton = event.target.closest("[data-view-order]");
  if (viewOrderButton) {
    state.selectedOrderId = Number(viewOrderButton.dataset.viewOrder);
    showScreen("status");
    return;
  }

  const vendorViewButton = event.target.closest("[data-vendor-view]");
  if (vendorViewButton) {
    state.selectedOrderId = Number(vendorViewButton.dataset.vendorView);
    vendorMessage.textContent = "";
    showScreen("vendor");
    return;
  }

  const navigationButton = event.target.closest("[data-go]");
  if (navigationButton) {
    const destination = navigationButton.dataset.go;
    if (isAllowedDestination(destination)) {
      if (destination === "status") {
        state.selectedOrderId = null; // the Order Status nav shows the latest order
      }
      showScreen(destination);
    }
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) {
    return;
  }

  if (actionButton.dataset.action === "logout") {
    state.activeRole = null;
    state.activeAccountId = null;
    state.activeOrderId = null;
    state.selectedOrderId = null;
    state.selectedVendorId = DEFAULT_VENDOR_ID;
    state.report = null;
    loginForm.reset();
    loginMessage.textContent = "";
    vendorMessage.textContent = ""; // ISS-U8-03
    clearCart(); // ISS-U8-02
    document.querySelector("#report-output").replaceChildren();
    document.querySelector("#followup-panel").hidden = true;
    document.querySelector("#report-message").textContent = "";
    document.querySelector("#demo-warning").hidden = true;
    document.querySelector("#demo-message").textContent = "";
    showScreen("login");
  }

  if (actionButton.dataset.action === "view-order") {
    showScreen("review");
  }

  if (actionButton.dataset.action === "clear-cart") {
    clearCart();
    renderReview();
    document.querySelector("#review-title").focus();
  }
});

submitOrderButton.addEventListener("click", () => {
  const selectedItems = buildSelectedItemsFromCart(state.cart);
  const result = validateStudentOrder(campusFoodLinkDB, state.activeAccountId, state.cartVendorId || state.selectedVendorId, selectedItems);

  if (!result.canContinue) {
    reviewMessage.textContent = result.reason;
    return;
  }

  const newOrder = createOrder(campusFoodLinkDB, state.activeAccountId, state.cartVendorId || state.selectedVendorId, selectedItems);
  state.selectedOrderId = newOrder.order_id;

  clearCart(); // ISS-U8-02
  reviewMessage.textContent = "";
  showScreen("status");
});

function runVendorAction(action, successMessage) {
  if (!state.activeOrderId) {
    return;
  }
  const updated = action(campusFoodLinkDB, state.activeOrderId, state.activeAccountId);
  vendorMessage.textContent = updated ? successMessage(state.activeOrderId) : "That action is not permitted for this order.";
  renderStatus();
  // Keep keyboard focus in the workflow when the activated control becomes disabled.
  if (updated) {
    const nextAction = [beginPreparingButton, markReadyButton, markCompletedButton].find((button) => !button.disabled);
    (nextAction || document.querySelector("#vendor-title")).focus();
  }
}

beginPreparingButton.addEventListener("click", () => {
  runVendorAction(beginPreparingOrder, () => "Current status updated to Preparing.");
});

markReadyButton.addEventListener("click", () => {
  runVendorAction(
    (db, orderId, accountId) => advanceOrderStatus(db, orderId, "Ready for Pickup", accountId),
    () => "Current status updated to Ready for Pickup."
  );
});

markCompletedButton.addEventListener("click", () => {
  runVendorAction(
    (db, orderId, accountId) => advanceOrderStatus(db, orderId, "Completed", accountId),
    () => "Current status updated to Completed."
  );
});

rejectOrderButton.addEventListener("click", () => {
  runVendorAction(
    rejectOrder,
    (orderId) => `Order rejected. ${formatCurrency(getRefundAmountForOrder(campusFoodLinkDB, orderId))} was refunded to the student.`
  );
});

updateCartCount();
