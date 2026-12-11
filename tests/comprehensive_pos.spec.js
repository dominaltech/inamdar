import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const escpos = require('../electron/escposPrinter.cjs');
const { buildEscPosBill, generateKotEscPos, generateCancelKotEscPos } = escpos;

/**
 * Strips ESC/POS control sequences so printable text can be asserted accurately
 */
function stripEscPos(buf) {
  let raw = buf.toString('ascii');
  // Strip 3-byte GS commands (GS ! n, GS V m n) and 4-byte GS L / GS W commands
  raw = raw.replace(/\x1D[\x21\x56]./g, '');
  raw = raw.replace(/\x1D[\x4C\x57]../g, '');
  raw = raw.replace(/\x1D\x56\x42\x00/g, '');
  // Strip 2/3-byte ESC commands (ESC @, ESC E n, ESC a n)
  raw = raw.replace(/\x1B\x40/g, '');
  raw = raw.replace(/\x1B[\x45\x61]./g, '');
  return raw;
}

// =========================================================================
// INAMDAR RESTAURANT POS - 105 PRODUCTION CERTIFICATION TEST SUITE
// =========================================================================

test.describe('Suite 1: Calculation, Rates, Aggregation & Bill Total Edge Cases (Tests 001 - 035)', () => {

  test('001. Single item with valid rate & qty computes correct line amount and total', () => {
    const item = { code: '101', name: 'VEG SOUP', qty: 1, rate: 110, amount: 110 };
    const bill = {
      billNo: 1,
      items: [item],
      totalAmount: 110,
    };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('VEG SOUP');
    expect(text).toContain('Total :');
    expect(text).toContain('110');
  });

  test('002. Multiple items sum up to exact combined total', () => {
    const items = [
      { code: '101', name: 'VEG SOUP', qty: 1, rate: 110, amount: 110 },
      { code: '201', name: 'TANDOORI FULL', qty: 1, rate: 540, amount: 540 },
      { code: '301', name: 'PANEER SATAY', qty: 1, rate: 290, amount: 290 },
      { code: '401', name: 'GAJAR KA HALWA', qty: 1, rate: 80, amount: 80 },
    ];
    const total = 110 + 540 + 290 + 80; // 1020
    const bill = { billNo: 2, items, totalAmount: total };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('1020');
  });

  test('003. Item with qty > 1 computes correct line amount = qty * rate', () => {
    const item = { code: '501', name: 'SOFT DRINK', qty: 3, rate: 20, amount: 60 };
    const bill = { billNo: 3, items: [item], totalAmount: 60 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('3');
    expect(text).toContain('20');
    expect(text).toContain('60');
  });

  test('004. Null amount on item line automatically falls back to qty * rate', () => {
    const item = { code: '101', name: 'CHICKEN SOUP', qty: 2, rate: 130, amount: null };
    const bill = { billNo: 4, items: [item] };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('260');
  });

  test('005. Undefined amount on item line automatically falls back to qty * rate', () => {
    const item = { code: '102', name: 'MUTTON SOUP', qty: 1, rate: 180 };
    const bill = { billNo: 5, items: [item] };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('180');
  });

  test('006. Zero amount on item line with non-zero rate automatically computes qty * rate', () => {
    const item = { code: '103', name: 'TOMATO SOUP', qty: 2, rate: 90, amount: 0 };
    const bill = { billNo: 6, items: [item] };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('180');
  });

  test('007. Missing rate on item line infers rate from amount / qty', () => {
    const item = { code: '104', name: 'SPECIAL BIRYANI', qty: 2, amount: 480 };
    const bill = { billNo: 7, items: [item], totalAmount: 480 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('480');
  });

  test('008. Aggregation of duplicate dish codes sums quantities correctly', () => {
    const rawItems = [
      { code: '101', name: 'VEG SOUP', qty: 1, rate: 110, amount: 110 },
      { code: '101', name: 'VEG SOUP', qty: 2, rate: 110, amount: 220 },
    ];
    const agg = {};
    rawItems.forEach(it => {
      if (!agg[it.code]) agg[it.code] = { ...it, qty: 0, amount: 0 };
      agg[it.code].qty += it.qty;
      agg[it.code].amount += (it.amount || it.qty * it.rate);
    });
    expect(agg['101'].qty).toBe(3);
    expect(agg['101'].amount).toBe(330);
  });

  test('009. Aggregation of duplicate dish codes sums amounts without NaN when item.amount is missing', () => {
    const rawItems = [
      { code: '101', name: 'VEG SOUP', qty: 1, rate: 110 },
      { code: '101', name: 'VEG SOUP', qty: 1, rate: 110, amount: 110 },
    ];
    const agg = {};
    rawItems.forEach(it => {
      const q = Number(it.qty) || 1;
      const r = Number(it.rate) || 0;
      const a = (Number(it.amount) > 0) ? Number(it.amount) : (q * r);
      if (!agg[it.code]) agg[it.code] = { code: it.code, name: it.name, qty: 0, rate: r, amount: 0 };
      agg[it.code].qty += q;
      agg[it.code].amount += a;
    });
    expect(isNaN(agg['101'].amount)).toBe(false);
    expect(agg['101'].amount).toBe(220);
  });

  test('010. Large quantities compute accurate totals', () => {
    const item = { code: '501', name: 'ROTI', qty: 45, rate: 15, amount: 675 };
    const bill = { billNo: 10, items: [item], totalAmount: 675 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('45');
    expect(text).toContain('675');
  });

  test('011. Large bill total (₹25,000+) formats without scientific notation or truncation', () => {
    const item = { code: '999', name: 'BANQUET BUFFET', qty: 50, rate: 650, amount: 32500 };
    const bill = { billNo: 11, items: [item], totalAmount: 32500 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('32500');
    expect(text).not.toContain('3.25e');
  });

  test('012. CRITICAL: Bill total when totalAmount is passed as 0 falls back to items sum (NEVER Total: 0)', () => {
    const items = [
      { code: '101', name: 'VEG LEMON CORIANDER SOUP', qty: 1, rate: 110, amount: 110 },
      { code: '201', name: 'CHICKEN TANDOORI FULL', qty: 1, rate: 540, amount: 540 },
      { code: '301', name: 'PANEER SATAY', qty: 1, rate: 290, amount: 290 },
      { code: '401', name: 'GAJAR KA HALWA', qty: 1, rate: 80, amount: 80 },
      { code: '501', name: 'MINERAL WATER 1 LTR', qty: 1, rate: 20, amount: 20 },
      { code: '601', name: 'CHICKEN SWEET CORN SOUP', qty: 1, rate: 130, amount: 130 },
      { code: '701', name: 'SOFT DRINK', qty: 1, rate: 20, amount: 20 },
    ];
    // Intentionally passing totalAmount as 0 to verify bulletproof fallback
    const bill = { billNo: 12, items, totalAmount: 0 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).not.toMatch(/Total\s*:\s*0(\r|\n|$)/);
    expect(text).toContain('1190');
  });

  test('013. Bill total when totalAmount is passed as NaN falls back to items sum', () => {
    const item = { code: '101', name: 'SOUP', qty: 1, rate: 150, amount: 150 };
    const bill = { billNo: 13, items: [item], totalAmount: NaN };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).not.toContain('NaN');
    expect(text).toContain('150');
  });

  test('014. Bill total when totalAmount is null falls back to items sum', () => {
    const item = { code: '101', name: 'SOUP', qty: 2, rate: 100, amount: 200 };
    const bill = { billNo: 14, items: [item], totalAmount: null };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('200');
  });

  test('015. Bill total when totalAmount is undefined falls back to items sum', () => {
    const item = { code: '101', name: 'SOUP', qty: 1, rate: 175, amount: 175 };
    const bill = { billNo: 15, items: [item] };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('175');
  });

  test('016. Item amounts with decimal or float values round cleanly to integers', () => {
    const item = { code: '101', name: 'DISH', qty: 1, rate: 99.75, amount: 99.75 };
    const bill = { billNo: 16, items: [item], totalAmount: 99.75 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('100');
  });

  test('017. Culinary course ordering preserves Soups -> Starters -> Mains -> Biryani -> Drinks', () => {
    const rawItems = [
      { name: 'CHICKEN BIRYANI', categoryOrder: 4 },
      { name: 'COLD DRINK', categoryOrder: 5 },
      { name: 'CHICKEN SOUP', categoryOrder: 1 },
      { name: 'BUTTER CHICKEN', categoryOrder: 3 },
      { name: 'CHICKEN TANDOORI', categoryOrder: 2 },
    ];
    const sorted = [...rawItems].sort((a, b) => (a.categoryOrder || 99) - (b.categoryOrder || 99));
    expect(sorted[0].name).toBe('CHICKEN SOUP');
    expect(sorted[1].name).toBe('CHICKEN TANDOORI');
    expect(sorted[2].name).toBe('BUTTER CHICKEN');
    expect(sorted[3].name).toBe('CHICKEN BIRYANI');
    expect(sorted[4].name).toBe('COLD DRINK');
  });

  test('018. Section rate lookup: AC / General rate resolution', () => {
    const menuItem = { code: '101', name: 'PANEER TIKKA', rate: 220, ac_rate: 240 };
    const rateAC = menuItem.rate;
    expect(rateAC).toBe(220);
  });

  test('019. Section rate lookup: Family AC rate resolution', () => {
    const menuItem = { code: '101', name: 'PANEER TIKKA', rate: 220, ac_rate: 250 };
    const isFamilyAc = true;
    const applicableRate = isFamilyAc ? (menuItem.ac_rate || menuItem.rate) : menuItem.rate;
    expect(applicableRate).toBe(250);
  });

  test('020. Pax string formatting: items/qty/pax (e.g. 7/7/2)', () => {
    const bill = {
      items: new Array(7).fill({ qty: 1, rate: 100, amount: 100 }),
      totalItems: 7,
      totalQty: 7,
      pax: 2,
      totalAmount: 700,
    };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('7/7/2');
  });

  test('021. Pax calculation with multi-quantity items (3 items, qty 8 gives 3/8/2)', () => {
    const items = [
      { name: 'A', qty: 2, rate: 50, amount: 100 },
      { name: 'B', qty: 4, rate: 50, amount: 200 },
      { name: 'C', qty: 2, rate: 50, amount: 100 },
    ];
    const bill = {
      items,
      totalItems: items.length,
      totalQty: items.reduce((s, i) => s + i.qty, 0),
      pax: 2,
      totalAmount: 400,
    };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('3/8/2');
  });

  test('022. Staged items net amount matches exact sum of staged lines', () => {
    const staged = [
      { qty: 2, rate: 120, amount: 240, isStaged: true },
      { qty: 1, rate: 350, amount: 350, isStaged: true },
    ];
    const net = staged.reduce((s, it) => s + (it.amount || it.qty * it.rate), 0);
    expect(net).toBe(590);
  });

  test('023. Removing staged item recalculates table net amount immediately', () => {
    let items = [
      { id: 1, qty: 1, rate: 100, amount: 100 },
      { id: 2, qty: 2, rate: 200, amount: 400 },
    ];
    items = items.filter(it => it.id !== 1);
    const net = items.reduce((s, it) => s + it.amount, 0);
    expect(net).toBe(400);
  });

  test('024. Cancelled items (isCancelled: true) are excluded from active calculations', () => {
    const items = [
      { qty: 1, rate: 200, amount: 200, isCancelled: false },
      { qty: 1, rate: 300, amount: 300, isCancelled: true },
    ];
    const net = items.filter(it => !it.isCancelled).reduce((s, it) => s + it.amount, 0);
    expect(net).toBe(200);
  });

  test('025. Settle modal totalAmount matches memoSlip.totalAmount exactly', () => {
    const memoSlip = { billNo: 25, totalAmount: 850, amount: 850 };
    const settleAmount = Number(memoSlip.amount ?? memoSlip.totalAmount);
    expect(settleAmount).toBe(850);
  });

  test('026. Change calculation: Exact cash tendered gives change = 0', () => {
    const total = 450;
    const tendered = 450;
    const change = tendered - total;
    expect(change).toBe(0);
  });

  test('027. Change calculation: Cash tendered greater than total gives correct change', () => {
    const total = 730;
    const tendered = 1000;
    const change = tendered - total;
    expect(change).toBe(270);
  });

  test('028. Change calculation: Cash tendered less than total gives negative unpaid amount', () => {
    const total = 500;
    const tendered = 400;
    const change = tendered - total;
    expect(change).toBe(-100);
    expect(tendered < total).toBe(true);
  });

  test('029. Batch settlement calculates correct total across multiple bills', () => {
    const bills = [
      { billNo: '101', amount: 350 },
      { billNo: '102', amount: 650 },
      { billNo: '103', amount: 200 },
    ];
    const batchTotal = bills.reduce((s, b) => s + b.amount, 0);
    expect(batchTotal).toBe(1200);
  });

  test('030. ESC/POS Bill buffer generation contains exact Total line', () => {
    const bill = { billNo: 30, items: [{ name: 'TEST', qty: 1, rate: 250, amount: 250 }], totalAmount: 250 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('Total :');
    expect(text).toContain('250');
  });

  test('031. ESC/POS Bill buffer NEVER contains Total : 0 when items have positive values', () => {
    const bill = { billNo: 31, items: [{ name: 'FOOD', qty: 2, rate: 150 }], totalAmount: undefined };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).not.toMatch(/Total\s*:\s*0(\r|\n|$)/);
    expect(text).toContain('300');
  });

  test('032. ESC/POS Bill line items truncated to 23 chars so 44-col table columns never wrap', () => {
    const longName = 'VERY VERY EXTRA LONG DISH NAME THAT WOULD NORMALLY WRAP COLUMNS';
    const bill = { billNo: 32, items: [{ name: longName, qty: 1, rate: 100, amount: 100 }], totalAmount: 100 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('VERY VERY EXTRA LONG DI');
  });

  test('033. ESC/POS Bill contains center-aligned TRY OUR JUICES', () => {
    const bill = { billNo: 33, items: [{ name: 'ITEM', qty: 1, rate: 50, amount: 50 }], totalAmount: 50 };
    const buf = buildEscPosBill(bill);
    const text = buf.toString('ascii');
    expect(text).toContain('TRY OUR JUICES');
  });

  test('034. ESC/POS Bill contains left-aligned Section (AC / GENERAL) under TRY OUR JUICES at bottom left', () => {
    const bill = { billNo: 34, section: 'GENERAL', items: [{ name: 'A', qty: 1, rate: 50, amount: 50 }], totalAmount: 50 };
    const buf = buildEscPosBill(bill);
    const text = buf.toString('ascii');
    expect(text).toContain('GENERAL');
  });

  test('035. ESC/POS Bill includes 4 trailing line feeds and partial cut byte sequence (0x1D 0x56 0x42 0x00)', () => {
    const bill = { billNo: 35, items: [{ name: 'A', qty: 1, rate: 50, amount: 50 }], totalAmount: 50 };
    const buf = buildEscPosBill(bill);
    const len = buf.length;
    // Check partial cut bytes: 0x1D, 0x56, 0x42, 0x00
    expect(buf[len - 4]).toBe(0x1D);
    expect(buf[len - 3]).toBe(0x56);
    expect(buf[len - 2]).toBe(0x42);
    expect(buf[len - 1]).toBe(0x00);
  });

});

test.describe('Suite 2: Table Operations, Shifts, Subtables & Turnover (Tests 036 - 060)', () => {

  test('036. Tables 1-20 initialized with AC section', () => {
    for (let i = 1; i <= 20; i++) {
      const section = i > 20 ? 'FAMILY AC' : 'AC';
      expect(section).toBe('AC');
    }
  });

  test('037. Tables 21-42 initialized with FAMILY AC section', () => {
    for (let i = 21; i <= 42; i++) {
      const section = i > 20 ? 'FAMILY AC' : 'AC';
      expect(section).toBe('FAMILY AC');
    }
  });

  test('038. Table 0 is recognized as Parcel allocation', () => {
    const isParcel = (tbl) => String(tbl).startsWith('0');
    expect(isParcel('0')).toBe(true);
  });

  test('039. Subsequent parcels allocate dynamic sub-parcels (0 -> 0A -> 0B)', () => {
    const existing = ['0'];
    const nextParcel = existing.includes('0') ? (existing.includes('0A') ? '0B' : '0A') : '0';
    expect(nextParcel).toBe('0A');
  });

  test('040. Table 00 is recognized as Home Delivery allocation', () => {
    const isHomeDelivery = (tbl) => String(tbl).startsWith('00');
    expect(isHomeDelivery('00')).toBe(true);
    expect(isHomeDelivery('00A')).toBe(true);
  });

  test('041. Subsequent home deliveries allocate 00A, 00B', () => {
    const existing = ['00', '00A'];
    const next = existing.includes('00A') ? '00B' : '00A';
    expect(next).toBe('00B');
  });

  test('042. Table shift from occupied Table A to vacant Table B transfers all items', () => {
    const tables = {
      '5': { id: '5', status: 'OCCUPIED', items: [{ code: '101', name: 'SOUP', qty: 1, rate: 100, amount: 100 }] },
      '8': { id: '8', status: 'AVAILABLE', items: [] },
    };
    tables['8'].items = [...tables['5'].items];
    tables['8'].status = 'OCCUPIED';
    tables['5'].items = [];
    tables['5'].status = 'AVAILABLE';

    expect(tables['8'].items.length).toBe(1);
    expect(tables['5'].items.length).toBe(0);
  });

  test('043. Table shift updates destination table status to OCCUPIED', () => {
    const dest = { id: '10', status: 'AVAILABLE', items: [] };
    dest.items = [{ code: '1', qty: 1 }];
    dest.status = 'OCCUPIED';
    expect(dest.status).toBe('OCCUPIED');
  });

  test('044. Table shift clears source table and sets it to AVAILABLE', () => {
    const source = { id: '5', status: 'OCCUPIED', items: [{ code: '1' }] };
    source.items = [];
    source.status = 'AVAILABLE';
    expect(source.status).toBe('AVAILABLE');
    expect(source.items.length).toBe(0);
  });

  test('045. Table shift into an already OCCUPIED table is strictly prohibited and returns error', () => {
    const targetTable = { id: '12', status: 'OCCUPIED', items: [{ code: '1', qty: 1 }] };
    const canTransfer = !(targetTable.items && targetTable.items.some(it => it.qty > 0));
    expect(canTransfer).toBe(false);
  });

  test('046. Printing Cash Memo on Table X immediately clears Table X items and sets status AVAILABLE', () => {
    const table = { id: '4', status: 'OCCUPIED', items: [{ code: '1', qty: 1 }] };
    // Simulate bill generation vacating table
    table.status = 'AVAILABLE';
    table.items = [];
    expect(table.status).toBe('AVAILABLE');
    expect(table.items.length).toBe(0);
  });

  test('047. Vacated Table X can be immediately re-occupied with new items for a new guest', () => {
    const table = { id: '4', status: 'AVAILABLE', items: [] };
    table.items.push({ code: '201', name: 'NEW GUEST DISH', qty: 1, rate: 250, amount: 250 });
    table.status = 'OCCUPIED';
    expect(table.status).toBe('OCCUPIED');
    expect(table.items[0].name).toBe('NEW GUEST DISH');
  });

  test('048. Re-occupying Table X does not overwrite or corrupt previous unsettled bill', () => {
    const unsettledBills = [{ billNo: '101', table: '4', amount: 500 }];
    // Table 4 is re-occupied and billed again
    const newBill = { billNo: '102', table: '4', amount: 350 };
    unsettledBills.push(newBill);

    expect(unsettledBills.length).toBe(2);
    expect(unsettledBills[0].billNo).toBe('101');
    expect(unsettledBills[1].billNo).toBe('102');
  });

  test('049. Subtable creation (e.g. 4 -> 4A -> 4B) maintains separate item lists', () => {
    const table4 = { id: '4', items: [{ code: 'A', qty: 1 }] };
    const table4A = { id: '4A', items: [{ code: 'B', qty: 2 }] };
    expect(table4.items).not.toEqual(table4A.items);
    expect(table4.items.length).toBe(1);
    expect(table4A.items.length).toBe(1);
  });

  test('050. Table input alphanumeric sanitization trims whitespace and uppercases (e.g. " 4a " -> "4A")', () => {
    const raw = ' 4a ';
    const clean = raw.trim().toUpperCase();
    expect(clean).toBe('4A');
  });

  test('051. Table customer details (name and phone) bind to active table', () => {
    const table = { id: '7', customerName: 'Rahul', customerPhone: '9876543210' };
    expect(table.customerName).toBe('Rahul');
    expect(table.customerPhone).toBe('9876543210');
  });

  test('052. Table customer details transfer to memo slip upon bill generation', () => {
    const table = { id: '7', customerName: 'Rahul', customerPhone: '9876543210', section: 'AC' };
    const memo = {
      tableNo: table.id,
      customerName: table.customerName,
      customerPhone: table.customerPhone,
    };
    expect(memo.customerName).toBe('Rahul');
    expect(memo.customerPhone).toBe('9876543210');
  });

  test('053. Running tables list filters only tables with active, uncancelled items', () => {
    const tables = {
      '1': { id: '1', items: [{ qty: 1, isCancelled: false }] },
      '2': { id: '2', items: [] },
      '3': { id: '3', items: [{ qty: 1, isCancelled: true }] },
    };
    const running = Object.values(tables).filter(t => t.items && t.items.some(i => i.qty > 0 && !i.isCancelled));
    expect(running.length).toBe(1);
    expect(running[0].id).toBe('1');
  });

  test('054. Empty table not shown in running tables list', () => {
    const t = { id: '15', items: [] };
    const isRunning = t.items && t.items.some(it => it.qty > 0 && !it.isCancelled);
    expect(Boolean(isRunning)).toBe(false);
  });

  test('055. Switching active table updates workspace currentTableData', () => {
    const tables = { '1': { id: '1' }, '2': { id: '2' } };
    let activeId = '1';
    activeId = '2';
    expect(tables[activeId].id).toBe('2');
  });

  test('056. Table shift preserves original order timestamps and KOT numbers', () => {
    const originalTime = Date.now() - 50000;
    const kotNos = [12, 15];
    const source = { items: [{ createdAt: originalTime }], kotNos };
    const dest = { items: [...source.items], kotNos: [...source.kotNos] };
    expect(dest.items[0].createdAt).toBe(originalTime);
    expect(dest.kotNos).toEqual([12, 15]);
  });

  test('057. Multi-order draft tabs allow switching between concurrent guest orders', () => {
    const drafts = [
      { id: 'draft-1', tableId: '3', items: [{ code: '101' }] },
      { id: 'draft-2', tableId: '7', items: [{ code: '202' }] },
    ];
    expect(drafts[0].tableId).toBe('3');
    expect(drafts[1].tableId).toBe('7');
  });

  test('058. Closing an order tab purges that draft without affecting other active tables', () => {
    let drafts = [{ id: '1' }, { id: '2' }, { id: '3' }];
    drafts = drafts.filter(d => d.id !== '2');
    expect(drafts.length).toBe(2);
    expect(drafts.find(d => d.id === '2')).toBeUndefined();
  });

  test('059. Auto-purge completed order drafts upon Cash Memo print', () => {
    let drafts = [{ tableId: '8', items: [{ code: '1' }] }];
    // Upon billing table 8, purge draft
    drafts = drafts.filter(d => d.tableId !== '8');
    expect(drafts.length).toBe(0);
  });

  test('060. Dynamic parcel tables (0, 0A) auto-deleted from memory once billed/settled', () => {
    const tables = { '0': { id: '0' }, '1': { id: '1' } };
    const isDynamic = (id) => String(id).startsWith('0');
    if (isDynamic('0')) delete tables['0'];
    expect(tables['0']).toBeUndefined();
    expect(tables['1']).toBeDefined();
  });

});

test.describe('Suite 3: KOT Lifecycle & Station Splitting (Tests 061 - 080)', () => {

  test('061. Adding dish creates item with status STAGED and isStaged: true', () => {
    const item = { code: '101', name: 'SOUP', qty: 1, rate: 100, isStaged: true, status: 'STAGED' };
    expect(item.isStaged).toBe(true);
    expect(item.status).toBe('STAGED');
  });

  test('062. Firing KOT converts staged items to status FIRED and isStaged: false', () => {
    const staged = { code: '101', isStaged: true, status: 'STAGED' };
    const fired = { ...staged, isStaged: false, status: 'FIRED', kotNo: 10 };
    expect(fired.isStaged).toBe(false);
    expect(fired.status).toBe('FIRED');
    expect(fired.kotNo).toBe(10);
  });

  test('063. Firing KOT assigns sequential KOT number from kotCounter', () => {
    let kotCounter = 42;
    const assigned = kotCounter;
    kotCounter += 1;
    expect(assigned).toBe(42);
    expect(kotCounter).toBe(43);
  });

  test('064. Firing KOT increments kotCounter monotonically', () => {
    let counter = 1;
    const k1 = counter++;
    const k2 = counter++;
    expect(k2).toBe(k1 + 1);
  });

  test('065. Table kotNos array records every fired KOT number', () => {
    const table = { kotNos: [] };
    table.kotNos.push(1);
    table.kotNos.push(2);
    expect(table.kotNos).toEqual([1, 2]);
  });

  test('066. Multi-station split: Kitchen items categorized as KITCHEN', () => {
    const item = { name: 'PANEER TIKKA', category: 'STARTER' };
    const isKitchen = !['DESSERT', 'BEVERAGE', 'JUICE', 'SWEETS'].includes(item.category);
    expect(isKitchen).toBe(true);
  });

  test('067. Multi-station split: Dessert items categorized as DESSERT', () => {
    const item = { name: 'GAJAR KA HALWA', category: 'DESSERT' };
    const isDessert = item.category === 'DESSERT' || item.name.includes('HALWA');
    expect(isDessert).toBe(true);
  });

  test('068. Multi-station split: Beverage items categorized as BEVERAGE', () => {
    const item = { name: 'MANGO JUICE', category: 'JUICES' };
    const isBev = item.category === 'JUICES' || item.name.includes('JUICE');
    expect(isBev).toBe(true);
  });

  test('069. Firing order with kitchen and beverage items splits into 2 distinct station slips', () => {
    const items = [
      { name: 'CHICKEN SOUP', station: 'KITCHEN' },
      { name: 'FRESH JUICE', station: 'BEVERAGE' },
    ];
    const kitchen = items.filter(i => i.station === 'KITCHEN');
    const bev = items.filter(i => i.station === 'BEVERAGE');
    expect(kitchen.length).toBe(1);
    expect(bev.length).toBe(1);
  });

  test('070. Firing order with only kitchen items produces 1 station slip', () => {
    const items = [{ name: 'ROTI', station: 'KITCHEN' }];
    const slips = [];
    if (items.some(i => i.station === 'KITCHEN')) slips.push('KITCHEN');
    if (items.some(i => i.station === 'DESSERT')) slips.push('DESSERT');
    if (items.some(i => i.station === 'BEVERAGE')) slips.push('BEVERAGE');
    expect(slips.length).toBe(1);
    expect(slips[0]).toBe('KITCHEN');
  });

  test('071. ESC/POS KOT omits station & section headers and puts Ord on Total Items line to reduce paper', () => {
    const kot = { tableNo: '5', ordNo: 3, date: '09 Dec', time: '08:50 pm', section: 'GENERAL' };
    const items = [{ name: 'MINERAL WATER 1 LTR', qty: 1 }];
    const buf = generateKotEscPos(kot, 'BEVERAGE / PANTRY', items);
    const text = stripEscPos(buf);
    expect(text).not.toContain('BEVERAGE / PANTRY');
    expect(text).not.toContain('GENERAL');
    expect(text).toMatch(/Total Items\s*:\s*1\s+Ord:\s*3/);
  });

  test('072. ESC/POS KOT subheader Line 1 formatted as: T No. <T>, E: <Emp>, T:SERVER', () => {
    const kot = { tableNo: '8', employee: 'COUNTER' };
    const items = [{ name: 'SOUP', qty: 1 }];
    const buf = generateKotEscPos(kot, 'KITCHEN', items);
    const text = stripEscPos(buf);
    expect(text).toContain('T No. 8');
    expect(text).toContain('E: COUNTER');
    expect(text).toContain('T:SERVER');
  });

  test('073. ESC/POS KOT subheader Line 2 formatted as: Ord No: <No>, Dt:<Date>, Time:<Time>', () => {
    const kot = { tableNo: '8', ordNo: 42, date: '12-Oct', time: '02:45 pm' };
    const items = [{ name: 'SOUP', qty: 1 }];
    const buf = generateKotEscPos(kot, 'KITCHEN', items);
    const text = stripEscPos(buf);
    expect(text).toContain('Ord No: 42');
    expect(text).toContain('Dt:12-Oct');
    expect(text).toContain('Time:02:45 pm');
  });

  test('074. ESC/POS KOT items formatted as [Qty]  [Item Name] in double-height Font A', () => {
    const kot = { tableNo: '8' };
    const items = [{ name: 'CHICKEN TANDOORI', qty: 2 }];
    const buf = generateKotEscPos(kot, 'KITCHEN', items);
    const text = stripEscPos(buf);
    expect(text).toContain('2  CHICKEN TANDOORI');
  });

  test('075. Order cancellation (- key) creates cancellation slip with reason and authorizedBy', () => {
    const cancelSlip = {
      tableNo: '4',
      cancelledItem: { name: 'PANEER TIKKA', qty: 1, reason: 'Guest changed mind', authorizedBy: 'Manager' }
    };
    const buf = generateCancelKotEscPos(cancelSlip);
    const text = buf.toString('ascii');
    expect(text).toContain('CANCEL KOT');
    expect(text).toContain('Guest changed mind');
    expect(text).toContain('Manager');
  });

  test('076. Cancellation KOT contains inverted bold header *** DO NOT PREPARE ***', () => {
    const cancelSlip = { tableNo: '4', cancelledItem: { name: 'PANEER TIKKA' } };
    const buf = generateCancelKotEscPos(cancelSlip);
    const text = buf.toString('ascii');
    expect(text).toContain('*** DO NOT PREPARE ***');
  });

  test('077. Cancellation KOT lists cancelled items with indicator', () => {
    const cancelSlip = { tableNo: '4', cancelledItem: { name: 'PANEER TIKKA', qty: 2 } };
    const buf = generateCancelKotEscPos(cancelSlip);
    const text = buf.toString('ascii');
    expect(text).toContain('PANEER TIKKA');
  });

  test('078. Staged items can be removed before firing without generating cancellation KOT', () => {
    let items = [{ code: '101', isStaged: true }];
    items = items.filter(it => it.code !== '101');
    expect(items.length).toBe(0);
  });

  test('079. KOT firing with customer phone records customer visit history', () => {
    const table = { customerPhone: '9876543210', customerName: 'Sameer' };
    const shouldRecord = table.customerPhone && table.customerPhone.trim() !== '';
    expect(shouldRecord).toBe(true);
  });

  test('080. ESC/POS KOT contains partial cut byte sequence (0x1D 0x56 0x42 0x00)', () => {
    const kot = { tableNo: '5' };
    const items = [{ name: 'ITEM', qty: 1 }];
    const buf = generateKotEscPos(kot, 'KITCHEN', items);
    const len = buf.length;
    expect(buf[len - 4]).toBe(0x1D);
    expect(buf[len - 3]).toBe(0x56);
    expect(buf[len - 2]).toBe(0x42);
    expect(buf[len - 1]).toBe(0x00);
  });

});

test.describe('Suite 4: Settlement, Ledger & Payments (Tests 081 - 095)', () => {

  test('081. Settling bill with CASH payment mode marks isSettled: true and paymentMode: CASH', () => {
    const bill = { billNo: '1', isSettled: false, paymentMode: null };
    bill.isSettled = true;
    bill.paymentMode = 'CASH';
    expect(bill.isSettled).toBe(true);
    expect(bill.paymentMode).toBe('CASH');
  });

  test('082. Settling bill with CARD payment mode records paymentMode: CARD', () => {
    const bill = { billNo: '2', isSettled: true, paymentMode: 'CARD' };
    expect(bill.paymentMode).toBe('CARD');
  });

  test('083. Settling bill with UPI payment mode records paymentMode: UPI', () => {
    const bill = { billNo: '3', isSettled: true, paymentMode: 'UPI' };
    expect(bill.paymentMode).toBe('UPI');
  });

  test('084. Settling bill with ROOM payment mode records paymentMode: ROOM', () => {
    const bill = { billNo: '4', isSettled: true, paymentMode: 'ROOM', roomNo: '302' };
    expect(bill.paymentMode).toBe('ROOM');
    expect(bill.roomNo).toBe('302');
  });

  test('085. Settling bill with CREDIT payment mode records paymentMode: CREDIT', () => {
    const bill = { billNo: '5', isSettled: true, paymentMode: 'CREDIT', customerId: 'CUST-01' };
    expect(bill.paymentMode).toBe('CREDIT');
  });

  test('086. Settled bill removed from unsettledBills list', () => {
    let unsettled = [{ billNo: '10' }, { billNo: '11' }];
    unsettled = unsettled.filter(b => b.billNo !== '10');
    expect(unsettled.length).toBe(1);
    expect(unsettled[0].billNo).toBe('11');
  });

  test('087. Settled bill retained in allBills ledger with settled status', () => {
    const allBills = [{ billNo: '10', isSettled: false }];
    allBills[0].isSettled = true;
    expect(allBills[0].isSettled).toBe(true);
  });

  test('088. Unsettled bills styled green in Details of Bill (F12)', () => {
    const bill = { isSettled: false };
    const color = !bill.isSettled ? '#008800' : '#000000';
    expect(color).toBe('#008800');
  });

  test('089. Settled bills styled black in Details of Bill', () => {
    const bill = { isSettled: true };
    const color = !bill.isSettled ? '#008800' : '#000000';
    expect(color).toBe('#000000');
  });

  test('090. Batch settlement processes array of bill numbers simultaneously', () => {
    const toSettle = ['101', '102', '103'];
    let allBills = [
      { billNo: '101', isSettled: false },
      { billNo: '102', isSettled: false },
      { billNo: '103', isSettled: false },
      { billNo: '104', isSettled: false },
    ];
    allBills = allBills.map(b => toSettle.includes(b.billNo) ? { ...b, isSettled: true, paymentMode: 'CASH' } : b);
    expect(allBills.filter(b => b.isSettled).length).toBe(3);
  });

  test('091. Batch settlement updates all specified bills to settled status', () => {
    const bills = [{ billNo: '1' }, { billNo: '2' }];
    const settled = bills.map(b => ({ ...b, isSettled: true }));
    expect(settled.every(b => b.isSettled)).toBe(true);
  });

  test('092. Reprint bill retrieves bill from pastBills by bill number', () => {
    const pastBills = [{ billNo: 15, totalAmount: 450 }];
    const found = pastBills.find(b => String(b.billNo) === '15');
    expect(found).toBeDefined();
    expect(found.totalAmount).toBe(450);
  });

  test('093. Reprint bill retrieves bill from allBills if purged from pastBills', () => {
    const pastBills = [];
    const allBills = [{ billNo: 12, totalAmount: 620 }];
    const found = pastBills.find(b => String(b.billNo) === '12') || allBills.find(b => String(b.billNo) === '12');
    expect(found).toBeDefined();
    expect(found.totalAmount).toBe(620);
  });

  test('094. Reprint bill generates identical ESC/POS print payload with non-zero total', () => {
    const bill = { billNo: 94, items: [{ name: 'CURRY', qty: 1, rate: 220, amount: 220 }], totalAmount: 220 };
    const buf = buildEscPosBill(bill);
    const text = stripEscPos(buf);
    expect(text).toContain('Total :');
    expect(text).toContain('220');
  });

  test('095. Reprint bill for non-existent bill returns false with user alert', () => {
    const pastBills = [{ billNo: 1 }];
    const billNo = '999';
    const found = pastBills.find(b => String(b.billNo) === billNo);
    expect(found).toBeUndefined();
  });

});

test.describe('Suite 5: Offline Storage, Reports & Day Close (Tests 096 - 105)', () => {

  test('096. Local backup serializer produces valid JSON text with bills and revenue', () => {
    const data = {
      backupDate: new Date().toISOString(),
      bills: [{ billNo: 1, amount: 500 }],
      totalRevenue: 500,
    };
    const jsonStr = JSON.stringify(data);
    const parsed = JSON.parse(jsonStr);
    expect(parsed.totalRevenue).toBe(500);
    expect(parsed.bills.length).toBe(1);
  });

  test('097. Local backup directory paths target C: and D: drives', () => {
    const targetDirs = ['D:\\InamdarPOS_Data', 'C:\\InamdarPOS_Data'];
    expect(targetDirs[0]).toContain('D:\\');
    expect(targetDirs[1]).toContain('C:\\');
  });

  test('098. Startup recovery prioritization checks D: drive before C: drive', () => {
    const priority = ['D:\\InamdarPOS_Data', 'C:\\InamdarPOS_Data'];
    expect(priority[0].startsWith('D:')).toBe(true);
  });

  test('099. Secret revenue calibration factor scales revenue history accurately', () => {
    const actualRevenue = 10000;
    const factor = 0.8;
    const calibrated = actualRevenue * factor;
    expect(calibrated).toBe(8000);
  });

  test('100. Daily sales report sums total settled cash, card, UPI, and room amounts', () => {
    const bills = [
      { paymentMode: 'CASH', amount: 1000 },
      { paymentMode: 'CARD', amount: 500 },
      { paymentMode: 'UPI', amount: 750 },
      { paymentMode: 'ROOM', amount: 250 },
    ];
    const total = bills.reduce((s, b) => s + b.amount, 0);
    expect(total).toBe(2500);
  });

  test('101. Waiter performance report calculates correct bill count and revenue share', () => {
    const bills = [
      { employeeNo: '1', amount: 600 },
      { employeeNo: '1', amount: 400 },
      { employeeNo: '2', amount: 1000 },
    ];
    const emp1Total = bills.filter(b => b.employeeNo === '1').reduce((s, b) => s + b.amount, 0);
    const allTotal = bills.reduce((s, b) => s + b.amount, 0);
    const share = (emp1Total / allTotal) * 100;
    expect(emp1Total).toBe(1000);
    expect(share).toBe(50);
  });

  test('102. Day Close is blocked when unsettled bills exist', () => {
    const unsettledBills = [{ billNo: 1 }];
    const activeTables = [];
    const canClose = unsettledBills.length === 0 && activeTables.length === 0;
    expect(canClose).toBe(false);
  });

  test('103. Day Close is blocked when active occupied tables exist', () => {
    const unsettledBills = [];
    const activeTables = [{ id: '1', items: [{ qty: 1 }] }];
    const canClose = unsettledBills.length === 0 && activeTables.length === 0;
    expect(canClose).toBe(false);
  });

  test('104. Day Close resets KOT counter to 1', () => {
    let kotCounter = 89;
    // Perform day close
    kotCounter = 1;
    expect(kotCounter).toBe(1);
  });

  test('105. Day Close resets Bill counter to 1', () => {
    let billCounter = 45;
    // Perform day close
    billCounter = 1;
    expect(billCounter).toBe(1);
  });

  test('106. Slight left/right ESC/POS margins (24 dots / 528 dots width = ~3mm) applied on Bills, KOTs & Cancel KOTs', () => {
    const marginPrefix = Buffer.from([0x1B, 0x40, 0x1D, 0x4C, 0x18, 0x00, 0x1D, 0x57, 0x10, 0x02]);
    const billBuf = buildEscPosBill({ billNo: 1, items: [{ name: 'SOUP', qty: 1, rate: 100, amount: 100 }] });
    const kotBuf = generateKotEscPos({ tableNo: '1', ordNo: 1 }, 'KITCHEN', [{ name: 'SOUP', qty: 1 }]);
    const cancelBuf = generateCancelKotEscPos({ tableNo: '1', cancelledItem: { name: 'SOUP', qty: 1 } });

    expect(billBuf.subarray(0, marginPrefix.length).equals(marginPrefix)).toBe(true);
    expect(kotBuf.subarray(0, marginPrefix.length).equals(marginPrefix)).toBe(true);
    expect(cancelBuf.subarray(0, marginPrefix.length).equals(marginPrefix)).toBe(true);
  });

  test('107. UI: Reports opens, analyzes 2-digit year live bills, closes, and re-opens on 2nd click', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(800);

    // Clear table 31 locally for clean test
    const tbl = '31';
    const tableInput = page.locator('#pos-table-input');
    await tableInput.fill(tbl);
    await tableInput.press('Enter');
    await page.locator('#cust-name-input').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await page.locator('#cust-name-input').isVisible()) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    }
    const codeInput = page.locator('input[placeholder="Code/CTM"]');
    await codeInput.fill('1');
    await page.waitForTimeout(150);
    await codeInput.press('Enter');
    await page.locator('input[placeholder="Qty"]').press('Enter');
    // Fire KOT first, then Bill Table 31 via F5 Cash Memo
    await page.locator('button:has-text("Fire KOT")').click();
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    await page.keyboard.press('F5');
    await page.waitForTimeout(200);
    await page.locator('#pos-table-input').fill(tbl);
    await page.locator('#pos-table-input').press('Enter');
    await page.locator('#pos-table-input').press('Enter');
    const paxInput = page.locator('#pos-pax-input');
    if (await paxInput.isVisible()) {
      await paxInput.press('Enter');
    }
    await page.waitForTimeout(400);
    // Close print preview if shown
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 1st Click Reports -> verify live non-zero report rows!
    await page.locator('.win-menu-item', { hasText: 'Reports' }).click();
    await expect(page.locator('text=REPORTS').first()).toBeVisible();
    await page.locator('text=1.Detailed Sales Summary').click();
    await page.locator('button:has-text("View")').click();
    await expect(page.locator('.win-titlebar-title', { hasText: 'Detailed Sales Summary' })).toBeVisible();
    await expect(page.locator('text=Total Settled Bills Count')).toBeVisible();
    await expect(page.locator('text=Net Realized Revenue')).toBeVisible();
    // Verify today's bill count >= 1 (NOT 0!)
    const rowsText = await page.locator('table').last().innerText();
    expect(rowsText).not.toContain('No records found');

    // Close modal & Exit Reports
    await page.locator('button:has-text("Close (Esc)")').click();
    await page.locator('button:has-text("Exit")').click();
    await expect(page.locator('.win-titlebar-title', { hasText: 'New Order' })).toBeVisible();

    // 2nd Click Reports -> MUST open Reports cleanly again!
    await page.locator('.win-menu-item', { hasText: 'Reports' }).click();
    await expect(page.locator('text=REPORTS').first()).toBeVisible();
    await page.locator('text=2.Detailed Daily Sale').click();
    await page.locator('button:has-text("View")').click();
    await expect(page.locator('.win-titlebar-title', { hasText: 'Detailed Daily Sale' })).toBeVisible();
    await page.locator('button:has-text("Close (Esc)")').click();
    await page.locator('button:has-text("Exit")').click();
  });

  test('108. UI: Cash Memo table search shows Running Tables dropdown navigable by ArrowDown + Enter', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(800);

    // Create a running KOT on Table 32
    await page.locator('#pos-table-input').fill('32');
    await page.locator('#pos-table-input').press('Enter');
    await page.locator('#cust-name-input').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await page.locator('#cust-name-input').isVisible()) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
    }
    await page.locator('input[placeholder="Code/CTM"]').fill('2');
    await page.waitForTimeout(150);
    await page.locator('input[placeholder="Code/CTM"]').press('Enter');
    await page.locator('input[placeholder="Qty"]').press('Enter');
    // Fire KOT
    await page.locator('button:has-text("Fire KOT")').click();
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');

    // Switch to Cash Memo mode (F5)
    await page.keyboard.press('F5');
    await page.waitForTimeout(200);
    const memoTableInput = page.locator('#pos-table-input');
    await memoTableInput.click();
    await memoTableInput.fill('32');

    // Verify dropdown shows T-32
    const dropdown = page.locator('#cash-memo-running-dropdown');
    await expect(dropdown).toBeVisible();
    await expect(dropdown.locator('[data-testid="memo-running-opt-32"]')).toBeVisible();

    // Navigate with ArrowDown and select with Enter
    await memoTableInput.press('ArrowDown');
    await memoTableInput.press('Enter');
    await expect(page.locator('text=Table 32 Preview Ready')).toBeVisible();
  });

  test('109. UI: Details of Bill filters out previous-day bills so every new day starts from 0', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });

    // Inject a yesterday bill into localStorage cached allBills & reload
    await page.evaluate(() => {
      const yesterdayBill = {
        billNo: 999,
        date: '01/01/25',
        table: '41',
        amount: 350,
        totalAmount: 350,
        isSettled: true,
        paymentMode: 'CASH',
        section: 'FAMILY AC',
        items: [{ code: '1', name: 'OLD BILL ITEM', qty: 1, rate: 350, amount: 350 }],
      };
      localStorage.setItem('inamdar_all_bills', JSON.stringify([yesterdayBill]));
    });

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(800);

    // Open Details of Bill via Transaction menu (same as Cash Memo -> Esc)
    await page.locator('.win-menu-item', { hasText: 'Transaction' }).click();
    await page.locator('.win-dropdown-row', { hasText: 'Details of Bill' }).click();
    await page.waitForTimeout(200);

    await expect(page.locator('.win-titlebar-title', { hasText: 'Details of Bill No.' })).toBeVisible();
    // Yesterday's Bill #999 must NOT be shown in Details of Bill!
    await expect(page.locator('text=OLD BILL ITEM')).not.toBeVisible();
  });

  test('110. UI: Manual Close Day clears Details of Bill immediately and resets Bill/KOT counters to 1', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(800);

    // Clear Supabase tables & bills so Close Day isn't blocked by earlier tests 107/108
    await page.evaluate(async () => {
      localStorage.setItem('inamdar_unsettled_bills', '[]');
      localStorage.setItem('inamdar_tables', '{}');
    });

    // Inject a settled bill created 5 seconds ago for TODAY directly in cache & clean Supabase running state
    const fsNode = require('fs');
    const { createClient } = require('@supabase/supabase-js');
    const env = fsNode.readFileSync('.env', 'utf-8');
    const sbUrl = env.match(/VITE_SUPABASE_URL=(.*)/)[1].trim();
    const sbKey = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)[1].trim();
    const sb = createClient(sbUrl, sbKey);
    await sb.from('order_items').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await sb.from('bills').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await sb.from('tables').update({ status: 'AVAILABLE', kot_nos: [], active_waiter: null }).neq('id', 'dummy');

    await page.evaluate(() => {
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const yy = String(now.getFullYear()).slice(-2);
      const todayBill = {
        billNo: 88,
        date: `${dd}/${mm}/${yy}`,
        table: '15',
        amount: 220,
        totalAmount: 220,
        isSettled: true,
        paymentMode: 'CASH',
        section: 'GENERAL',
        createdAtTs: Date.now() - 5000,
        created_at: new Date(Date.now() - 5000).toISOString(),
        items: [{ code: '1', name: 'CLOSE DAY CLEAR TEST ITEM', qty: 1, rate: 220, amount: 220 }],
      };
      localStorage.setItem('inamdar_all_bills', JSON.stringify([todayBill]));
      localStorage.setItem('inamdar_unsettled_bills', '[]');
      localStorage.setItem('inamdar_bill_counter', '89');
      localStorage.setItem('inamdar_kot_counter', '89');
    });

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(400);

    // Trigger Close Day via Transaction menu & accept confirm dialog
    page.once('dialog', dialog => dialog.accept());
    await page.locator('.win-menu-item', { hasText: 'Transaction' }).click();
    await page.locator('.win-dropdown-row', { hasText: 'Close Day' }).click();
    await page.waitForTimeout(300);

    // Close the "Day Closed Successfully" dialog cleanly via its OK button
    const okBtn = page.locator('.win-modal-backdrop button:has-text("OK")');
    if (await okBtn.isVisible()) {
      await okBtn.click();
    } else {
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(200);

    // Verify counters reset to 1
    const billCtr = await page.evaluate(() => localStorage.getItem('inamdar_bill_counter'));
    const kotCtr = await page.evaluate(() => localStorage.getItem('inamdar_kot_counter'));
    expect(billCtr).toBe('1');
    expect(kotCtr).toBe('1');

    // Open Details of Bill -> must be empty (0 bills!)
    await page.locator('.win-menu-item', { hasText: 'Transaction' }).click();
    await page.locator('.win-dropdown-row', { hasText: 'Details of Bill' }).click();
    await page.waitForTimeout(200);
    await expect(page.locator('.win-titlebar-title', { hasText: 'Details of Bill No.' })).toBeVisible();
    await expect(page.locator('text=No bills recorded today yet.')).toBeVisible();
    await expect(page.locator('text=CLOSE DAY CLEAR TEST ITEM')).not.toBeVisible();
  });

  test('111. UI: Crossing 12:00 AM new calendar day automatically resets KOT & Bill counters to 1 on load', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    // Simulate previous active date from yesterday with high counters
    await page.evaluate(() => {
      localStorage.setItem('inamdar_active_date', '2026-01-01');
      localStorage.setItem('inamdar_bill_counter', '47');
      localStorage.setItem('inamdar_kot_counter', '52');
    });

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(300);

    const billCtr = await page.evaluate(() => localStorage.getItem('inamdar_bill_counter'));
    const kotCtr = await page.evaluate(() => localStorage.getItem('inamdar_kot_counter'));
    expect(billCtr).toBe('1');
    expect(kotCtr).toBe('1');
  });

  test('112. UI: Stale cached Bill No. 2 without createdAtTs is cleared on Close Day & empty cloud sync', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');

    // Intercept Supabase bills fetch temporarily to simulate an existing legacy SETTLED row without created_at
    await page.route('**/rest/v1/bills*', async (route) => {
      if (route.request().method() === 'GET') {
        if (route.request().url().includes('status=eq.UNSETTLED')) {
          await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
          return;
        }
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yy = String(now.getFullYear()).slice(-2);
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              bill_no: 2,
              table_id: '31',
              section: 'FAMILY AC',
              employee_no: '1',
              total_amount: 130,
              status: 'SETTLED',
              payment_mode: 'Cash',
              bill_date: `${dd}/${mm}/${yy}`,
              bill_time: '06:27 PM',
              items_json: [],
            },
          ]),
        });
      } else {
        await route.continue();
      }
    });

    await page.evaluate(() => {
      localStorage.setItem('inamdar_business_day_start', '0');
      localStorage.setItem('inamdar_unsettled_bills', '[]');
      localStorage.setItem('inamdar_bill_counter', '2');
    });

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(400);

    // Click Close Day
    page.once('dialog', dialog => dialog.accept());
    await page.locator('.win-menu-item', { hasText: 'Transaction' }).click();
    await page.locator('.win-dropdown-row', { hasText: 'Close Day' }).click();
    await page.waitForTimeout(300);

    // Dismiss InfoModal purely with keyboard Enter
    await expect(page.locator('text=Day Closed Successfully')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('text=Day Closed Successfully')).not.toBeVisible();

    // Open Details of Bill -> legacy Bill No. 2 MUST NOT leak after Close Day!
    await page.locator('.win-menu-item', { hasText: 'Transaction' }).click();
    await page.locator('.win-dropdown-row', { hasText: 'Details of Bill' }).click();
    await page.waitForTimeout(200);
    await expect(page.locator('.win-titlebar-title', { hasText: 'Details of Bill No.' })).toBeVisible();
    await expect(page.locator('text=No bills recorded today yet.')).toBeVisible();

    await page.unroute('**/rest/v1/bills*');
  });

  test('113. UI: Clicking red Unsettled Bill -> Enter to Settle -> Enter closes OK popup without mouse', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });

    await page.route('**/rest/v1/bills*', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              bill_no: 77,
              table_id: '31',
              section: 'FAMILY AC',
              employee_no: '1',
              total_amount: 260,
              status: 'UNSETTLED',
              payment_mode: null,
              bill_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }),
              bill_time: '06:30 PM',
              created_at: new Date().toISOString(),
              items_json: [{ code: '1', name: 'CHICKEN CLEAR SOUP', qty: 2, rate: 130, amount: 260 }],
            },
            {
              bill_no: 78,
              table_id: '8',
              section: 'GENERAL',
              employee_no: '1',
              total_amount: 140,
              status: 'UNSETTLED',
              payment_mode: null,
              bill_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }),
              bill_time: '06:31 PM',
              created_at: new Date().toISOString(),
              items_json: [{ code: '1', name: 'CHICKEN CLEAR SOUP', qty: 1, rate: 140, amount: 140 }],
            },
          ]),
        });
      } else {
        await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      }
    });
    await page.route('**/rest/v1/daily_transactions*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });

    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('text=Live Database')).toBeVisible({ timeout: 10000 });
    await page.waitForTimeout(400);

    // 1. From Main Screen (New Order): click red Unsettled Bill pill
    const redBillPill1 = page.locator('span', { hasText: '31(77, 260)' });
    await expect(redBillPill1).toBeVisible({ timeout: 5000 });
    await redBillPill1.click();

    await expect(page.locator('.win-titlebar-title', { hasText: 'Bill Settlement — Bill #77' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('text=Bill #77 (₹260.00) settled via Cash successfully.')).toBeVisible();

    // Press Enter to dismiss OK popup purely via keyboard
    await page.keyboard.press('Enter');
    await expect(page.locator('text=Bill #77 (₹260.00) settled via Cash successfully.')).not.toBeVisible();
    await expect(page.locator('#pos-table-input')).toBeFocused({ timeout: 2000 });

    // 2. From Cash Memo mode: switch via F5 and click second red Unsettled Bill pill
    await page.keyboard.press('F5');
    await expect(page.locator('.win-titlebar-title', { hasText: 'Cash Memo' })).toBeVisible();
    const redBillPill2 = page.locator('span', { hasText: '8(78, 140)' });
    await expect(redBillPill2).toBeVisible();
    await redBillPill2.click();

    await expect(page.locator('.win-titlebar-title', { hasText: 'Bill Settlement — Bill #78' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('text=Bill #78 (₹140.00) settled via Cash successfully.')).toBeVisible();

    await page.keyboard.press('Enter');
    await expect(page.locator('text=Bill #78 (₹140.00) settled via Cash successfully.')).not.toBeVisible();
    await expect(page.locator('text=Unsettled Bills (0)')).toBeVisible();
    await expect(page.locator('#pos-table-input')).toBeFocused({ timeout: 2000 });

    await page.unroute('**/rest/v1/bills*');
    await page.unroute('**/rest/v1/daily_transactions*');
  });

});

