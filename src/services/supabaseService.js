import { supabase, isSupabaseConfigured } from '../supabaseClient';
import { isKitchenItem } from '../data/menuService';

// 1. Fetch all restaurant dining tables and their active dishes
export async function fetchLiveTables() {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data: tablesData, error: tablesErr } = await supabase
      .from('tables')
      .select('*')
      .order('id');

    if (tablesErr) {
      console.warn('Supabase fetchLiveTables error:', tablesErr);
      return null;
    }

    // Fetch active order items
    const { data: itemsData, error: itemsErr } = await supabase
      .from('order_items')
      .select('*')
      .order('created_at', { ascending: true });

    if (itemsErr) {
      console.warn('Supabase fetch order_items error:', itemsErr);
      return null;
    }

    // Map items to their respective tables
    const itemsByTable = {};
    (itemsData || []).forEach(it => {
      const tblId = it.table_id;
      if (!itemsByTable[tblId]) itemsByTable[tblId] = [];
      itemsByTable[tblId].push({
        id: it.id,
        code: it.item_code,
        name: it.item_name,
        qty: Number(it.qty),
        rate: Number(it.rate),
        amount: Number(it.amount),
        category: it.category,
        categoryOrder: it.category_order,
        customization: it.customization || '',
        isStaged: it.is_staged,
        isCancelled: it.is_cancelled,
        kotNo: it.kot_number,
        status: it.status,
      });
    });

    const tablesMap = {};
    (tablesData || []).forEach(tbl => {
      const activeKotNos = Array.isArray(tbl.kot_nos) ? tbl.kot_nos.map(Number) : [];
      const activeItems = (tbl.status === 'AVAILABLE' || activeKotNos.length === 0)
        ? []
        : (itemsByTable[tbl.id] || []).filter(it => activeKotNos.includes(Number(it.kotNo)));

      const isDynamic = String(tbl.id).startsWith('0') || /^[0-9]+[A-Z]$/i.test(String(tbl.id));
      // Dynamic delivery/parcel/sub-table orders: once completed (AVAILABLE or no active items), do not retain in memory
      if (isDynamic && (tbl.status === 'AVAILABLE' || activeItems.length === 0)) {
        return;
      }

      tablesMap[tbl.id] = {
        id: tbl.id,
        section: (tbl.section === 'GENERAL' || tbl.section === 'AC') ? 'AC' : tbl.section,
        waiter: tbl.active_waiter || '1 COUNTER',
        status: activeItems.length > 0 ? 'OCCUPIED' : (tbl.status || 'AVAILABLE'),
        pax: tbl.pax || (tbl.section === 'FAMILY AC' ? 4 : 2),
        customerName: tbl.customer_name || '',
        customerPhone: tbl.customer_phone || '',
        kotNos: tbl.kot_nos || [],
        items: activeItems,
      };
    });

    return tablesMap;
  } catch (err) {
    console.warn('fetchLiveTables exception:', err);
    return null;
  }
}

// 1B. Fetch active items for a single specific table (Delta fetch, zero full DB re-fetch)
export async function fetchOrderItemsForTable(tableId) {
  if (!isSupabaseConfigured() || !tableId) return [];

  try {
    const { data: tblData } = await supabase
      .from('tables')
      .select('status, kot_nos')
      .eq('id', String(tableId))
      .maybeSingle();

    if (!tblData || tblData.status === 'AVAILABLE' || !tblData.kot_nos || tblData.kot_nos.length === 0) {
      return [];
    }

    const activeKotNos = Array.isArray(tblData.kot_nos) ? tblData.kot_nos.map(Number) : [];
    let query = supabase
      .from('order_items')
      .select('*')
      .eq('table_id', String(tableId));

    if (activeKotNos.length > 0) {
      query = query.in('kot_number', activeKotNos);
    }

    const { data, error } = await query.order('created_at', { ascending: true });

    if (error) throw error;

    return (data || []).map(it => ({
      id: it.id,
      code: it.item_code,
      name: it.item_name,
      qty: Number(it.qty),
      rate: Number(it.rate),
      amount: Number(it.amount),
      category: it.category,
      categoryOrder: it.category_order,
      customization: it.customization || '',
      isStaged: it.is_staged,
      isCancelled: it.is_cancelled,
      kotNo: it.kot_number,
      status: it.status,
    }));
  } catch (err) {
    console.warn(`fetchOrderItemsForTable(${tableId}) error:`, err);
    return [];
  }
}

// 1C. Fetch items for a specific KOT (Delta fetch from Captain PWA)
export async function fetchOrderItemsForKot(kotId) {
  if (!isSupabaseConfigured() || !kotId) return [];

  try {
    const { data, error } = await supabase
      .from('order_items')
      .select('*')
      .eq('kot_id', kotId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.warn(`fetchOrderItemsForKot(${kotId}) error:`, err);
    return [];
  }
}

// 2. Fetch Unsettled Bills
export async function fetchLiveUnsettledBills() {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await supabase
      .from('bills')
      .select('*')
      .eq('status', 'UNSETTLED')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('fetchLiveUnsettledBills error:', error);
      return null;
    }

    return (data || []).map(b => ({
      table: b.table_id,
      tableNo: b.table_id,
      billNo: String(b.bill_no),
      amount: Number(b.total_amount),
      totalAmount: Number(b.total_amount),
      id: b.id,
      time: b.bill_time,
      date: b.bill_date,
      customerName: b.customer_name || '',
      customerPhone: b.customer_phone || '',
      section: b.section === 'AC' ? 'GENERAL' : b.section,
      hall: b.section === 'AC' ? 'GENERAL' : b.section,
      isSettled: false,
      items: (b.items_json || []).map(it => ({
        code: it.code,
        name: it.name,
        qty: Number(it.qty),
        rate: Number(it.rate),
        amount: Number(it.amount ?? (it.qty * it.rate)),
      })),
    }));
  } catch (err) {
    console.warn('fetchLiveUnsettledBills exception:', err);
    return null;
  }
}

// 2B. Fetch All Recent Bills (Both Settled & Unsettled for Ledger & F12)
export async function fetchLiveAllBills() {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await supabase
      .from('bills')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      console.warn('fetchLiveAllBills error:', error);
      return null;
    }

    return (data || []).map(b => ({
      billNo: String(b.bill_no),
      table: b.table_id,
      tableNo: b.table_id,
      waiter: b.employee_no || '1 COUNTER',
      section: b.section === 'AC' ? 'GENERAL' : b.section,
      hall: b.section === 'AC' ? 'GENERAL' : b.section,
      amount: Number(b.total_amount),
      totalAmount: Number(b.total_amount),
      disc: Number(b.discount || 0),
      tax: Number(b.tax || 0),
      isSettled: b.status === 'SETTLED',
      paymentMode: b.payment_mode,
      date: b.bill_date,
      time: b.bill_time,
      created_at: b.created_at,
      createdAtTs: b.created_at ? Date.parse(b.created_at) : 0,
      customerName: b.customer_name || '',
      customerPhone: b.customer_phone || '',
      items: (b.items_json || []).map(it => ({
        code: it.code,
        name: it.name,
        qty: Number(it.qty),
        rate: Number(it.rate),
        amount: Number(it.amount ?? (it.qty * it.rate)),
      })),
    }));
  } catch (err) {
    console.warn('fetchLiveAllBills exception:', err);
    return null;
  }
}

// 3. Fetch Daily Transactions for Today's Sales
export async function fetchLiveDailyTransactions() {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await supabase
      .from('daily_transactions')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('fetchLiveDailyTransactions error:', error);
      return null;
    }

    return (data || []).map(t => ({
      id: t.id,
      billNo: t.bill_no,
      tableId: t.table_id,
      amount: Number(t.amount),
      paymentMode: t.payment_mode,
      time: t.settled_time,
      timestamp: new Date(t.created_at).getTime(),
    }));
  } catch (err) {
    console.warn('fetchLiveDailyTransactions exception:', err);
    return null;
  }
}

const BUSINESS_DAY_EPOCH_MS = 1767225600000; // 2026-01-01T00:00:00Z

export function getLocalTodayIsoDate() {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// 4. Fetch Daily Sequential Counters (KOT and Bill) + Business Day Reset Metadata
export async function fetchLiveCounters() {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await supabase
      .from('pos_counters')
      .select('*');

    if (error) {
      console.warn('fetchLiveCounters error:', error);
      return null;
    }

    const result = {
      kotCounter: 1,
      billCounter: 1,
      lastResetDate: null,
      businessDayStartTs: 0,
    };
    (data || []).forEach(row => {
      if (row.counter_key === 'daily_kot_counter') {
        result.kotCounter = Number(row.counter_val) || 1;
        if (row.last_reset_date) result.lastResetDate = String(row.last_reset_date).slice(0, 10);
      }
      if (row.counter_key === 'daily_bill_counter') {
        result.billCounter = Number(row.counter_val) || 1;
        if (!result.lastResetDate && row.last_reset_date) {
          result.lastResetDate = String(row.last_reset_date).slice(0, 10);
        }
      }
      if (row.counter_key === 'business_day_start_sec' && Number(row.counter_val) > 0) {
        result.businessDayStartTs = BUSINESS_DAY_EPOCH_MS + (Number(row.counter_val) * 1000);
      }
    });

    return result;
  } catch (err) {
    console.warn('fetchLiveCounters exception:', err);
    return null;
  }
}

// 5. Fire KOT and Save Items into Supabase
export async function fireKotInSupabase({ tableId, section, waiterName, customerName = '', customerPhone = '', kotNumber, items, source = 'POS_COUNTER' }) {
  if (!isSupabaseConfigured()) return null;

  try {
    const sec = section === 'AC' ? 'GENERAL' : section;

    // Fast-path: Try Atomic RPC Function (1 single ACID transaction, zero roundtrips)
    try {
      const rpcItems = (items || []).map(it => ({
        code: String(it.code),
        name: it.name,
        qty: Number(it.qty),
        rate: Number(it.rate),
        amount: Number(it.amount ?? (it.qty * it.rate)),
        category: it.category || 'UNCATEGORIZED',
        department: isKitchenItem(it) ? 'KITCHEN' : 'PANTRY',
      }));

      const { data: rpcRes, error: rpcErr } = await supabase.rpc('fire_kot', {
        p_table_id: String(tableId),
        p_section: sec,
        p_waiter_name: waiterName || '1 COUNTER',
        p_customer_name: customerName,
        p_customer_phone: customerPhone,
        p_items: rpcItems,
      });

      if (!rpcErr && rpcRes && rpcRes.success) {
        return {
          id: rpcRes.kot_id,
          kot_number: rpcRes.kot_number,
          table_id: rpcRes.table_id,
        };
      }
    } catch (rpcEx) {
      console.warn('fire_kot RPC fallback to multi-query:', rpcEx);
    }

    // Fallback: Safe multi-request transactional writes
    // Ensure table record exists in 'tables' table (prevents FK violation on dynamic subtables / home delivery)
    await supabase
      .from('tables')
      .upsert({
        id: tableId,
        section: sec,
        active_waiter: waiterName || '1 COUNTER',
        status: 'OCCUPIED',
        customer_name: customerName,
        customer_phone: customerPhone,
        pax: 2,
      }, { onConflict: 'id' });

    // A. Insert KOT Header
    const { data: kotRecord, error: kotErr } = await supabase
      .from('kots')
      .insert([{
        kot_number: kotNumber,
        table_id: tableId,
        section: sec,
        waiter_name: waiterName,
        customer_name: customerName,
        customer_phone: customerPhone,
        department: 'ALL',
        source: source,
        status: 'PENDING'
      }])
      .select()
      .single();

    if (kotErr) throw kotErr;

    // B. Insert Order Items (with kitchen vs pantry flag)
    const itemsPayload = items.map(it => ({
      kot_id: kotRecord.id,
      kot_number: kotNumber,
      table_id: tableId,
      item_code: String(it.code),
      item_name: it.name,
      qty: Number(it.qty),
      rate: Number(it.rate),
      amount: Number(it.amount),
      category: it.category || 'UNCATEGORIZED',
      category_order: it.categoryOrder ?? 99,
      customization: it.customization || '',
      department: isKitchenItem(it) ? 'KITCHEN' : 'PANTRY',
      is_staged: false,
      is_cancelled: false,
      status: 'PENDING'
    }));

    const { error: itemsErr } = await supabase
      .from('order_items')
      .insert(itemsPayload);

    if (itemsErr) throw itemsErr;

    // C. Update Table status to OCCUPIED and append KOT number
    const { data: tableData } = await supabase
      .from('tables')
      .select('kot_nos')
      .eq('id', tableId)
      .single();

    const existingKots = tableData?.kot_nos || [];
    const updatedKots = Array.from(new Set([...existingKots, kotNumber]));

    await supabase
      .from('tables')
      .update({
        status: 'OCCUPIED',
        active_waiter: waiterName,
        customer_name: customerName,
        customer_phone: customerPhone,
        kot_nos: updatedKots,
        updated_at: new Date().toISOString()
      })
      .eq('id', tableId);

    // D. Increment daily KOT counter
    await supabase
      .from('pos_counters')
      .update({ counter_val: kotNumber + 1 })
      .eq('counter_key', 'daily_kot_counter');

    return kotRecord;
  } catch (err) {
    console.error('fireKotInSupabase error:', err);
    return null;
  }
}

// 6. Generate Cash Memo (Billing) in Supabase
export async function saveBillInSupabase(billData) {
  if (!isSupabaseConfigured()) return null;

  try {
    const cleanTbl = String(billData.tableNo || billData.table || '').trim().toUpperCase();
    const baseTbl = cleanTbl.replace(/[A-Z]/g, '');
    const variants = Array.from(new Set([cleanTbl, baseTbl, `${baseTbl}A`].filter(Boolean)));

    const payload = {
      bill_no: billData.billNo,
      table_id: cleanTbl,
      section: billData.section === 'AC' ? 'GENERAL' : billData.section,
      employee_no: billData.employeeNo || '1',
      customer_name: billData.customerName || '',
      customer_phone: billData.customerPhone || '',
      subtotal: billData.totalAmount,
      discount: 0,
      tax: 0,
      total_amount: billData.totalAmount,
      total_items: billData.totalItems,
      total_qty: billData.totalQty,
      status: 'UNSETTLED',
      bill_date: billData.date,
      bill_time: billData.time,
      items_json: billData.items,
      created_at: new Date().toISOString()
    };

    // 1. Insert independent bill record into bills table
    const { data, error } = await supabase
      .from('bills')
      .insert([payload])
      .select()
      .single();

    if (error) throw error;

    // 2. Increment daily bill counter
    await supabase
      .from('pos_counters')
      .update({ counter_val: billData.billNo + 1 })
      .eq('counter_key', 'daily_bill_counter');

    // 3. Free table in Supabase so Captain App and POS immediately see it as AVAILABLE for new guests
    await supabase
      .from('tables')
      .update({
        status: 'AVAILABLE',
        active_waiter: '1 COUNTER',
        customer_name: '',
        customer_phone: '',
        pax: 2,
        kot_nos: [],
        updated_at: new Date().toISOString()
      })
      .in('id', variants);

    // If dynamic order slot (takeaway / delivery / dynamic sub-table), purge from tables table
    const isDynamicTbl = String(cleanTbl).startsWith('0') || /^[0-9]+[A-Z]$/i.test(String(cleanTbl));
    if (isDynamicTbl) {
      supabase.from('tables').delete().in('id', variants).then();
    }

    // 4. Clear active order items for this table in Supabase (snapshot safely stored in bills.items_json)
    await supabase
      .from('order_items')
      .delete()
      .in('table_id', variants);

    // 5. Mark KOTs for this table as SERVED in Supabase
    await supabase
      .from('kots')
      .update({ status: 'SERVED' })
      .in('table_id', variants)
      .in('status', ['PENDING', 'ACCEPTED', 'PREPARING', 'READY']);

    return data;
  } catch (err) {
    console.error('saveBillInSupabase error:', err);
    return null;
  }
}

// 7. Settle Bill in Supabase (Removes unsettled bill from cloud; revenue stored strictly locally in C: and D: files)
export async function settleBillInSupabase({ tableId, billNo }) {
  if (!isSupabaseConfigured()) return null;

  try {
    // A. Remove the unsettled bill from cloud so settled revenue records remain local and private
    if (billNo) {
      await supabase
        .from('bills')
        .delete()
        .eq('bill_no', Number(billNo));
    } else if (tableId) {
      await supabase
        .from('bills')
        .delete()
        .eq('table_id', String(tableId))
        .eq('status', 'UNSETTLED');
    }

    // Decoupled from cloud revenue: Revenue is stored strictly in local disk files (C: and D: drives)
    return true;
  } catch (err) {
    console.error('settleBillInSupabase error:', err);
    return false;
  }
}

// 8. Order Item Cancellation with Audit Log in Supabase
export async function cancelItemInSupabase({ tableId, itemCode, itemName, qty, rate, reason, authorizedBy, kotNumber }) {
  if (!isSupabaseConfigured()) return null;

  try {
    const cancelQty = -Math.abs(Number(qty) || 1);
    const cancelAmount = cancelQty * rate;

    // A. Insert negative row in order_items
    await supabase
      .from('order_items')
      .insert([{
        table_id: tableId,
        kot_number: kotNumber || 0,
        item_code: String(itemCode),
        item_name: itemName,
        qty: cancelQty,
        rate: rate,
        amount: cancelAmount,
        category: 'CANCELLED',
        category_order: 99,
        is_staged: false,
        is_cancelled: true,
        cancel_reason: reason,
        authorized_by: authorizedBy,
        status: 'CANCELLED'
      }]);

    // B. Insert into cancellations_audit
    await supabase
      .from('cancellations_audit')
      .insert([{
        table_id: tableId,
        kot_number: kotNumber || 0,
        item_code: String(itemCode),
        item_name: itemName,
        qty: Math.abs(Number(qty)),
        rate: rate,
        reason: reason,
        authorized_by: authorizedBy
      }]);

    return true;
  } catch (err) {
    console.error('cancelItemInSupabase error:', err);
    return false;
  }
}

// 9. Table Shift in Supabase (Transfer all items to destination)
export async function transferTableInSupabase(fromTableId, toTableId) {
  if (!isSupabaseConfigured()) return null;

  try {
    // Fast-path: Atomic transfer RPC
    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('transfer_table', {
        p_from_table: String(fromTableId),
        p_to_table: String(toTableId),
      });

      if (!rpcErr && rpcRes && rpcRes.success) {
        return true;
      }
    } catch (rpcEx) {
      console.warn('transfer_table RPC fallback:', rpcEx);
    }

    // Move all items from source table to target table
    await supabase
      .from('order_items')
      .update({ table_id: toTableId })
      .eq('table_id', fromTableId);

    // Free source table
    await supabase
      .from('tables')
      .update({ status: 'AVAILABLE', kot_nos: [], updated_at: new Date().toISOString() })
      .eq('id', fromTableId);

    // Occupy target table
    await supabase
      .from('tables')
      .update({ status: 'OCCUPIED', updated_at: new Date().toISOString() })
      .eq('id', toTableId);

    return true;
  } catch (err) {
    console.error('transferTableInSupabase error:', err);
    return false;
  }
}

// 10. End of Day Close / New Day Reset in Supabase (Reset Daily Counters + Persist Business Day Start)
export async function closeDayInSupabase(resetTs = Date.now()) {
  if (!isSupabaseConfigured()) return null;

  try {
    const localToday = getLocalTodayIsoDate();
    await supabase
      .from('pos_counters')
      .update({ counter_val: 1, last_reset_date: localToday })
      .in('counter_key', ['daily_kot_counter', 'daily_bill_counter']);

    // Persist business day reset timestamp across devices/reloads
    const secSinceEpoch = Math.max(1, Math.floor((resetTs - BUSINESS_DAY_EPOCH_MS) / 1000));
    await supabase
      .from('pos_counters')
      .upsert(
        {
          counter_key: 'business_day_start_sec',
          counter_val: secSinceEpoch,
          last_reset_date: localToday,
        },
        { onConflict: 'counter_key' }
      );

    return true;
  } catch (err) {
    console.error('closeDayInSupabase error:', err);
    return false;
  }
}

// 11. Realtime Sync Listener (Subscribes to Captain orders, Table updates, KDS changes, Menu & Categories, Customers)
export function subscribeToSupabaseRealtime({ onTableUpdate, onIncomingKot, onBillUpdate, onMenuUpdate, onCategoryUpdate, onCustomerUpdate }) {
  if (!isSupabaseConfigured()) return () => {};

  const channel = supabase
    .channel('pos_realtime_hub')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tables' }, payload => {
      if (onTableUpdate) onTableUpdate(payload);
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'kots' }, payload => {
      if (onIncomingKot) onIncomingKot(payload.new);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bills' }, payload => {
      if (onBillUpdate) onBillUpdate(payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, payload => {
      console.log('Realtime Menu update:', payload);
      if (onMenuUpdate) onMenuUpdate(payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_categories' }, payload => {
      console.log('Realtime Category update:', payload);
      if (onCategoryUpdate) onCategoryUpdate(payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, payload => {
      console.log('Realtime Customer update:', payload);
      if (onCustomerUpdate) onCustomerUpdate(payload);
    })
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

// 12. Fetch Dynamic Menu Items from Supabase
export async function fetchLiveMenuItems() {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await supabase
      .from('menu_items')
      .select('*')
      .order('category_order', { ascending: true })
      .order('code', { ascending: true });

    if (error) {
      console.warn('fetchLiveMenuItems error:', error);
      return null;
    }

    return (data || []).map(row => ({
      code: String(row.code),
      name: (row.name || '').toUpperCase(),
      category: row.category || 'UNCATEGORIZED',
      categoryOrder: Number(row.category_order) || 99,
      acRate: Number(row.ac_rate) || 0,
      hallRate: Number(row.hall_rate) || Number(row.ac_rate) || 0,
      isKitchen: row.is_kitchen ?? true,
      isAvailable: row.is_available ?? true,
    }));
  } catch (err) {
    console.warn('fetchLiveMenuItems exception:', err);
    return null;
  }
}

// 13. Save / Upsert Menu Item in Supabase
export async function saveMenuItemInSupabase(item) {
  if (!isSupabaseConfigured() || !item?.code) return null;

  try {
    const payload = {
      code: String(item.code).trim(),
      name: (item.name || '').toUpperCase().trim(),
      category: (item.category || 'UNCATEGORIZED').toUpperCase().trim(),
      category_order: Number(item.categoryOrder) || 99,
      ac_rate: Number(item.acRate) || 0,
      hall_rate: Number(item.hallRate) || Number(item.acRate) || 0,
      is_kitchen: item.isKitchen !== false,
      is_available: item.isAvailable !== false,
    };

    const { data, error } = await supabase
      .from('menu_items')
      .upsert(payload, { onConflict: 'code' })
      .select();

    if (error) throw error;
    return data;
  } catch (err) {
    console.error('saveMenuItemInSupabase error:', err);
    return null;
  }
}

// 13B. Delete Menu Item from Supabase
export async function deleteMenuItemInSupabase(code) {
  if (!isSupabaseConfigured() || !code) return false;

  try {
    const { error } = await supabase
      .from('menu_items')
      .delete()
      .eq('code', String(code).trim());

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('deleteMenuItemInSupabase error:', err);
    return false;
  }
}

// 13C. Fetch Live Menu Categories from Supabase
export async function fetchLiveCategories() {
  if (!isSupabaseConfigured()) return null;

  try {
    // 1. Try dedicated menu_categories table first
    const { data: catData, error: catErr } = await supabase
      .from('menu_categories')
      .select('*')
      .order('category_order', { ascending: true });

    if (!catErr && Array.isArray(catData) && catData.length > 0) {
      return catData.map(c => ({
        id: c.id,
        name: (c.name || '').toUpperCase().trim(),
        categoryOrder: Number(c.category_order) || 99,
        department: c.department || 'KITCHEN',
        isActive: c.is_active ?? true,
      }));
    }

    // 2. Fallback: derive distinct categories directly from menu_items
    const { data: itemsData, error: itemsErr } = await supabase
      .from('menu_items')
      .select('category, category_order, is_kitchen')
      .order('category_order', { ascending: true });

    if (itemsErr) {
      console.warn('fetchLiveCategories fallback error:', itemsErr);
      return null;
    }

    const seen = new Map();
    (itemsData || []).forEach(row => {
      const cat = (row.category || '').toUpperCase().trim();
      if (cat && !seen.has(cat)) {
        seen.set(cat, {
          name: cat,
          categoryOrder: Number(row.category_order) || 99,
          department: row.is_kitchen === false ? 'PANTRY' : 'KITCHEN',
          isActive: true,
        });
      }
    });

    return Array.from(seen.values()).sort((a, b) => a.categoryOrder - b.categoryOrder);
  } catch (err) {
    console.warn('fetchLiveCategories exception:', err);
    return null;
  }
}

// 13D. Save / Upsert Category in Supabase
export async function saveCategoryInSupabase(category) {
  if (!isSupabaseConfigured() || !category?.name) return null;

  const catName = category.name.toUpperCase().trim();
  const catOrder = Number(category.categoryOrder) || 99;
  const dept = category.department || 'KITCHEN';

  try {
    // 1. Upsert into menu_categories (if table exists)
    try {
      await supabase
        .from('menu_categories')
        .upsert({
          name: catName,
          category_order: catOrder,
          department: dept,
          is_active: category.isActive !== false,
        }, { onConflict: 'name' });
    } catch (_) {
      // Table may not yet be migrated; fallback gracefully
    }

    // 2. Cascade category_order to member items in menu_items
    await supabase
      .from('menu_items')
      .update({ category_order: catOrder })
      .eq('category', catName);

    return { name: catName, categoryOrder: catOrder, department: dept, isActive: true };
  } catch (err) {
    console.error('saveCategoryInSupabase error:', err);
    return null;
  }
}

// 13E. Update Category Orders in Supabase (Batch Reordering)
export async function updateCategoriesOrderInSupabase(categoriesList) {
  if (!isSupabaseConfigured() || !Array.isArray(categoriesList)) return false;

  try {
    for (let i = 0; i < categoriesList.length; i++) {
      const cat = categoriesList[i];
      const newOrder = i + 1;
      const catName = (cat.name || '').toUpperCase().trim();

      // Update menu_categories
      try {
        await supabase
          .from('menu_categories')
          .update({ category_order: newOrder })
          .eq('name', catName);
      } catch (_) {}

      // Cascade new order to all dishes belonging to this category
      await supabase
        .from('menu_items')
        .update({ category_order: newOrder })
        .eq('category', catName);
    }
    return true;
  } catch (err) {
    console.error('updateCategoriesOrderInSupabase error:', err);
    return false;
  }
}

// 13F. Rename Category in Supabase & Cascade to Items
export async function renameCategoryInSupabase(oldName, newName) {
  if (!isSupabaseConfigured() || !oldName || !newName) return false;

  const cleanOld = oldName.toUpperCase().trim();
  const cleanNew = newName.toUpperCase().trim();

  try {
    // 1. Update menu_categories
    try {
      await supabase
        .from('menu_categories')
        .update({ name: cleanNew })
        .eq('name', cleanOld);
    } catch (_) {}

    // 2. Cascade rename to all menu_items
    await supabase
      .from('menu_items')
      .update({ category: cleanNew })
      .eq('category', cleanOld);

    return true;
  } catch (err) {
    console.error('renameCategoryInSupabase error:', err);
    return false;
  }
}

// 13G. Delete Category in Supabase
export async function deleteCategoryInSupabase(categoryName) {
  if (!isSupabaseConfigured() || !categoryName) return false;
  const cleanName = categoryName.toUpperCase().trim();

  try {
    await supabase
      .from('menu_categories')
      .delete()
      .eq('name', cleanName);
    return true;
  } catch (err) {
    console.error('deleteCategoryInSupabase error:', err);
    return false;
  }
}

// 14. Fetch Credit Accounts
export async function fetchLiveCreditAccounts() {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await supabase
      .from('credit_accounts')
      .select('*')
      .order('customer_name', { ascending: true });

    if (error) {
      console.warn('fetchLiveCreditAccounts error:', error);
      return null;
    }
    return data;
  } catch (err) {
    console.warn('fetchLiveCreditAccounts exception:', err);
    return null;
  }
}

// 15. Record Audit Action in Supabase
export async function logAuditActionInSupabase({ actionType, details, tableId, billNo, operatorName = '1. Operator' }) {
  if (!isSupabaseConfigured()) return null;

  try {
    await supabase.from('audit_logs').insert([{
      action_type: actionType,
      details: details,
      table_id: tableId ? String(tableId) : null,
      bill_no: billNo ? String(billNo) : null,
      operator_name: operatorName,
    }]);
  } catch (err) {
    console.warn('logAuditActionInSupabase exception:', err);
  }
}

// 16. Comprehensive Live Reports Data Bundle
export async function fetchLiveReportsBundle() {
  if (!isSupabaseConfigured()) return null;

  try {
    const [billsRes, txRes, itemsRes, kotsRes, creditsRes, menuRes, customersRes] = await Promise.all([
      supabase.from('bills').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('daily_transactions').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('order_items').select('*').order('created_at', { ascending: false }).limit(1000),
      supabase.from('kots').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('credit_accounts').select('*').order('customer_name', { ascending: true }),
      supabase.from('menu_items').select('*').order('code', { ascending: true }),
      supabase.from('customers').select('*').order('last_visit', { ascending: false }).limit(500),
    ]);

    const formattedBills = (billsRes.data || []).map(b => ({
      billNo: String(b.bill_no),
      table: b.table_id,
      tableNo: b.table_id,
      waiter: b.employee_no || '1 COUNTER',
      section: b.section === 'AC' ? 'GENERAL' : b.section,
      hall: b.section === 'AC' ? 'GENERAL' : b.section,
      amount: Number(b.total_amount),
      totalAmount: Number(b.total_amount),
      disc: Number(b.discount || 0),
      tax: Number(b.tax || 0),
      isSettled: b.status === 'SETTLED',
      paymentMode: b.payment_mode,
      date: b.bill_date,
      time: b.bill_time,
      created_at: b.created_at,
      createdAtTs: b.created_at ? Date.parse(b.created_at) : 0,
      customerName: b.customer_name || '',
      customerPhone: b.customer_phone || '',
      items: (b.items_json || []).map(it => ({
        code: it.code,
        name: it.name,
        qty: Number(it.qty),
        rate: Number(it.rate),
        amount: Number(it.amount ?? (it.qty * it.rate)),
      })),
    }));

    return {
      bills: formattedBills,
      dailyTransactions: txRes.data || [],
      orderItems: itemsRes.data || [],
      kots: kotsRes.data || [],
      creditAccounts: creditsRes.data || [],
      customers: customersRes.data || [],
      menuItems: (menuRes.data || []).map(m => ({
        code: String(m.code),
        name: m.name,
        category: m.category,
        rate: Number(m.ac_rate || m.hall_rate || 0),
        rates: {
          AC: Number(m.ac_rate || 0),
          'FAMILY AC': Number(m.hall_rate || m.ac_rate || 0),
          PARCEL: Number(m.ac_rate || 0),
        }
      }))
    };
  } catch (err) {
    console.warn('fetchLiveReportsBundle exception:', err);
    return null;
  }
}

// 14A. Upsert Table in Supabase
export async function upsertTableInSupabase(tbl) {
  if (!isSupabaseConfigured() || !tbl || !tbl.id) return false;
  try {
    const { error } = await supabase
      .from('tables')
      .upsert({
        id: String(tbl.id).trim().toUpperCase(),
        section: tbl.section || 'AC',
        active_waiter: tbl.waiter || '1 COUNTER',
        status: tbl.status || 'AVAILABLE',
        pax: Number(tbl.pax) || 2,
        kot_nos: tbl.kotNos || [],
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('upsertTableInSupabase error:', err);
    return false;
  }
}

// 14B. Delete Table in Supabase
export async function deleteTableInSupabase(tableId) {
  if (!isSupabaseConfigured() || !tableId) return false;
  try {
    const cleanId = String(tableId).trim().toUpperCase();
    const { error } = await supabase
      .from('tables')
      .delete()
      .eq('id', cleanId);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('deleteTableInSupabase error:', err);
    return false;
  }
}

// 14C. Batch Reassign Table Range in Supabase
export async function batchReassignTableSectionInSupabase(tableIds, newSection) {
  if (!isSupabaseConfigured() || !Array.isArray(tableIds) || tableIds.length === 0) return false;
  try {
    const cleanIds = tableIds.map(id => String(id).trim().toUpperCase());
    const { error } = await supabase
      .from('tables')
      .update({ section: newSection, updated_at: new Date().toISOString() })
      .in('id', cleanIds);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('batchReassignTableSectionInSupabase error:', err);
    return false;
  }
}

// 15. Fetch Live Customers from Supabase
export async function fetchLiveCustomers() {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('last_visit', { ascending: false });

    if (error) {
      console.warn('fetchLiveCustomers error:', error);
      return null;
    }

    return (data || []).map(row => {
      const visits = Number(row.visit_count) || 1;
      const spent = Number(row.total_spent) || 0;
      const last = row.last_visit || row.created_at || new Date().toISOString();
      const parsedHistory = Array.isArray(row.history)
        ? row.history
        : (typeof row.history === 'string' ? JSON.parse(row.history || '[]') : []);

      return {
        phone: String(row.phone || '').trim(),
        name: (row.name || '').trim(),
        visit_count: visits,
        visitCount: visits,
        total_spent: spent,
        totalSpent: spent,
        last_visit: last,
        lastVisit: last,
        history: parsedHistory,
      };
    });
  } catch (err) {
    console.warn('fetchLiveCustomers exception:', err);
    return null;
  }
}

// 16. Upsert / Save Customer in Database
export async function saveCustomerInSupabase(cust) {
  if (!isSupabaseConfigured() || !cust || !cust.phone) return false;
  try {
    const cleanPhone = String(cust.phone).trim();
    const cleanName = String(cust.name || 'Guest').trim();

    // Query existing record to guarantee visits and spend are never wiped or reduced
    const { data: existing } = await supabase
      .from('customers')
      .select('visit_count, total_spent, history, name')
      .eq('phone', cleanPhone)
      .maybeSingle();

    const existingVisits = Number(existing?.visit_count) || 0;
    const existingSpent = Number(existing?.total_spent) || 0;
    const passedVisits = (cust.visit_count !== undefined && cust.visit_count !== null) ? Number(cust.visit_count) : 0;
    const passedSpent = (cust.total_spent !== undefined && cust.total_spent !== null) ? Number(cust.total_spent) : 0;

    const visits = Math.max(passedVisits, existingVisits, 1);
    const spent = Math.max(passedSpent, existingSpent);
    const lastVisit = cust.last_visit || cust.lastVisit || new Date().toISOString();
    const history = Array.isArray(cust.history) && cust.history.length > 0
      ? cust.history
      : (Array.isArray(existing?.history) ? existing.history : []);

    const { error } = await supabase
      .from('customers')
      .upsert({
        phone: cleanPhone,
        name: cleanName !== 'Guest' ? cleanName : (existing?.name || cleanName),
        visit_count: visits,
        total_spent: spent,
        last_visit: lastVisit,
        history,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'phone' });

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('saveCustomerInSupabase error:', err);
    return false;
  }
}

// 17. Record Customer Visit & Order in Supabase
export async function recordCustomerVisitInSupabase({ phone, name, billNo, kotNo, table, amount, items = [] }) {
  if (!isSupabaseConfigured() || !phone) return false;
  try {
    const cleanPhone = String(phone).trim();
    const cleanName = String(name || 'Guest').trim();
    const now = new Date();
    const numAmount = Number(amount) || 0;
    const finalBillNo = billNo ? String(billNo).trim() : (kotNo ? `KOT-${kotNo}` : '');

    const { data: existing } = await supabase
      .from('customers')
      .select('*')
      .eq('phone', cleanPhone)
      .maybeSingle();

    const visitEntry = {
      billNo: finalBillNo,
      kotNo: kotNo ? String(kotNo) : null,
      table: table || '',
      date: now.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }),
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
      amount: numAmount,
      items: (items || []).map(it => ({
        code: it.code || '',
        name: it.name || '',
        qty: it.qty || 1,
        rate: it.rate || 0,
        amount: Number(it.amount ?? ((it.qty || 1) * (it.rate || 0))),
      })),
    };

    if (existing) {
      const currentHistory = Array.isArray(existing.history)
        ? existing.history
        : (typeof existing.history === 'string' ? JSON.parse(existing.history || '[]') : []);

      // Deduplicate visit if same billNo already recorded
      const existingIdx = currentHistory.findIndex(h =>
        finalBillNo && String(h.billNo || '').trim() === finalBillNo
      );

      let updatedHistory;
      let updatedVisits;
      let updatedSpent;

      if (existingIdx >= 0) {
        // Update existing record and adjust spend difference without double-incrementing visits
        const prevAmt = Number(currentHistory[existingIdx].amount) || 0;
        const diff = numAmount - prevAmt;
        updatedHistory = [...currentHistory];
        updatedHistory[existingIdx] = {
          ...updatedHistory[existingIdx],
          ...visitEntry,
          amount: numAmount,
        };
        updatedVisits = Number(existing.visit_count) || 1;
        updatedSpent = Math.max(0, (Number(existing.total_spent) || 0) + diff);
      } else {
        // New visit! Increment visit_count and total_spent
        updatedHistory = [visitEntry, ...currentHistory];
        updatedVisits = (Number(existing.visit_count) || 0) + 1;
        updatedSpent = (Number(existing.total_spent) || 0) + numAmount;
      }

      await supabase
        .from('customers')
        .update({
          name: cleanName !== 'Guest' ? cleanName : existing.name,
          visit_count: updatedVisits,
          total_spent: updatedSpent,
          last_visit: now.toISOString(),
          history: updatedHistory,
          updated_at: now.toISOString(),
        })
        .eq('phone', cleanPhone);
    } else {
      await supabase
        .from('customers')
        .insert([{
          phone: cleanPhone,
          name: cleanName,
          visit_count: 1,
          total_spent: numAmount,
          last_visit: now.toISOString(),
          history: [visitEntry],
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        }]);
    }
    return true;
  } catch (err) {
    console.error('recordCustomerVisitInSupabase error:', err);
    return false;
  }
}

// 18. Delete Customer in Supabase
export async function deleteCustomerInSupabase(phone) {
  if (!isSupabaseConfigured() || !phone) return false;
  try {
    const cleanPhone = String(phone).trim();
    const { error } = await supabase
      .from('customers')
      .delete()
      .eq('phone', cleanPhone);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('deleteCustomerInSupabase error:', err);
    return false;
  }
}

// 19. Save / Upsert Credit Account in Supabase
export async function saveCreditAccountInSupabase(account) {
  if (!isSupabaseConfigured() || !account) return false;
  try {
    const { error } = await supabase
      .from('credit_accounts')
      .upsert({
        id: String(account.id),
        customer_name: String(account.name || account.customer_name || 'Customer'),
        phone: String(account.phone || ''),
        balance: Number(account.balance || 0),
        credit_limit: Number(account.creditLimit || account.credit_limit || 15000),
        status: account.status || 'ACTIVE',
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('saveCreditAccountInSupabase error:', err);
    return false;
  }
}

// 20. Live Staff Users
export async function fetchLiveStaffUsers() {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await supabase
      .from('staff_users')
      .select('*')
      .order('id', { ascending: true });
    if (error) throw error;
    return data;
  } catch (err) {
    console.warn('fetchLiveStaffUsers error:', err);
    return null;
  }
}

export async function saveStaffUserInSupabase(staff) {
  if (!isSupabaseConfigured() || !staff?.id) return false;
  try {
    const { error } = await supabase
      .from('staff_users')
      .upsert({
        id: String(staff.id),
        name: String(staff.name),
        role: staff.role || 'WAITER',
        pin: String(staff.pin || '1234'),
        is_active: staff.isActive !== false,
      }, { onConflict: 'id' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('saveStaffUserInSupabase error:', err);
    return false;
  }
}

// 21. Live Audit Logs
export async function fetchLiveAuditLogs() {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return data;
  } catch (err) {
    console.warn('fetchLiveAuditLogs error:', err);
    return null;
  }
}





