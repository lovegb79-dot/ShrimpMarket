/**
 * ShrimpMarket — Real-Time Supabase Database Service Layer
 * 100% Aligned with Data Dictionary (`docs/reference/ShrimpMarket Data Dictionary.xlsx`)
 *
 * Tables used:
 *  - `products` (+ `farms`, `shrimp_types`, `product_images`, `locations`)
 *  - `rfq_requests`, `deals`, `deal_status_history`
 *  - `crew_bookings`, `crews`, `qc_records`
 *  - `shipping_quotes`, `shipping_providers`, `shipments`
 *
 * - Primary backend: Supabase PostgreSQL + Realtime (`supabase.channel('public-changes')`)
 * - Local optimistic cache: `src/core/store.js` (instant UI response & offline testability)
 */

import { getState, saveState } from '../core/store.js';
import { registerAccount, resolveProvinceUuid } from '../core/auth.js';
import {
  createLotListing,
  sendRfq,
  transitionDealStatus,
  bookCrewForLot,
  respondCrewBooking,
  recordHarvestActualWeighing,
  submitTransportQuote,
  submitDealThreePartReview,
  payAndActivateBuyerPro,
  approveFarmVerification,
  setBuyerProTier,
  updateReferencePrice,
  updateSystemSettings,
  updateFarmProfile,
  submitWorkerApplication,
  searchCrews,
} from '../core/workflow.js';
import { getSupabaseClient } from './supabaseClient.js';
import { DEFAULT_LIVE_WHITELEG_PRICES } from '../data/mocPrices.js';
import { THAILAND_PROVINCES } from '../data/thailandProvinces.js';

let realtimeChannel = null;
let syncStatus = 'local_fallback'; // 'connected' | 'connecting' | 'local_fallback'

export function getSupabaseSyncStatus() {
  return syncStatus;
}

/* ==================== DATA DICTIONARY UUID & ENUM MAPS ==================== */

const LOCATION_CODE_TO_UUID = {
  chachoengsao: '10000000-0000-4000-8000-000000000001',
  chonburi: '10000000-0000-4000-8000-000000000002',
  samut_sakhon: '10000000-0000-4000-8000-000000000003',
  bangkok: '10000000-0000-4000-8000-000000000004',
  rayong: '10000000-0000-4000-8000-000000000005',
  nakhon_pathom: '10000000-0000-4000-8000-000000000006',
  chiang_mai: '10000000-0000-4000-8000-000000000007',
  khon_kaen: '10000000-0000-4000-8000-000000000008',
  phuket: '10000000-0000-4000-8000-000000000009',
};
const UUID_TO_LOCATION_CODE = Object.fromEntries(
  Object.entries(LOCATION_CODE_TO_UUID).map(([k, v]) => [v, k]),
);

const SPECIES_CODE_TO_UUID = {
  whiteleg: '20000000-0000-4000-8000-000000000001',
  river_prawn: '20000000-0000-4000-8000-000000000002',
  black_tiger: '20000000-0000-4000-8000-000000000003',
  lobster: '20000000-0000-4000-8000-000000000004',
};
const UUID_TO_SPECIES_CODE = Object.fromEntries(
  Object.entries(SPECIES_CODE_TO_UUID).map(([k, v]) => [v, k]),
);

const USER_LOCAL_TO_UUID = {
  u_farmer_01: '30000000-0000-4000-8000-000000000001',
  u_farmer_02: '30000000-0000-4000-8000-000000000002',
  u_buyer_free: '30000000-0000-4000-8000-000000000003',
  u_buyer_pro: '30000000-0000-4000-8000-000000000004',
  u_crew_01: '30000000-0000-4000-8000-000000000005',
  u_transport_01: '30000000-0000-4000-8000-000000000006',
  u_admin_01: '30000000-0000-4000-8000-000000000007',
  u_super_admin: '30000000-0000-4000-8000-000000000008',
};
const UUID_TO_USER_LOCAL = Object.fromEntries(
  Object.entries(USER_LOCAL_TO_UUID).map(([k, v]) => [v, k]),
);

const FARM_OWNER_TO_UUID = {
  u_farmer_01: '40000000-0000-4000-8000-000000000001',
  u_farmer_02: '40000000-0000-4000-8000-000000000002',
};

const CREW_LOCAL_TO_UUID = {
  crew_01: '70000000-0000-4000-8000-000000000001',
};

const PROVIDER_LOCAL_TO_UUID = {
  u_transport_01: '80000000-0000-4000-8000-000000000001',
};

const PRODUCT_LOCAL_TO_UUID = {
  lot_001: '51000000-0000-4000-8000-000000000001',
  lot_002: '51000000-0000-4000-8000-000000000002',
  lot_003: '51000000-0000-4000-8000-000000000003',
  lot_004: '51000000-0000-4000-8000-000000000004',
};

const DEAL_LOCAL_TO_UUID = {
  deal_001: '61000000-0000-4000-8000-000000000001',
  deal_002: '61000000-0000-4000-8000-000000000002',
};

const BOOKING_LOCAL_TO_UUID = {
  cb_001: '71000000-0000-4000-8000-000000000001',
};

const DEAL_STATUS_TO_DB = {
  RFQ_Sent: 'pending_response',
  Quoted: 'quotation_sent',
  Negotiating: 'negotiating',
  Confirmed: 'confirmed',
  Harvest_Scheduled: 'preparing_harvest',
  Harvested_Weighed: 'preparing_shipment',
  In_Transit: 'shipping',
  Delivered: 'delivered',
  Completed: 'completed',
  Cancelled: 'cancelled',
};
const DEAL_STATUS_FROM_DB = Object.fromEntries(
  Object.entries(DEAL_STATUS_TO_DB).map(([k, v]) => [v, k]),
);

const PRODUCT_STATUS_TO_DB = {
  Draft: 'draft',
  Pending: 'pending_approval',
  Published: 'published',
  Reserved: 'reserved',
  Sold_Out: 'sold_out',
  Expired: 'expired',
  Rejected: 'rejected',
};
const PRODUCT_STATUS_FROM_DB = Object.fromEntries(
  Object.entries(PRODUCT_STATUS_TO_DB).map(([k, v]) => [v, k]),
);

const BOOKING_STATUS_TO_DB = {
  Pending: 'requested',
  Confirmed: 'accepted',
  Declined: 'declined',
  Expired: 'expired',
  Completed: 'completed',
  Cancelled: 'cancelled',
};
const BOOKING_STATUS_FROM_DB = Object.fromEntries(
  Object.entries(BOOKING_STATUS_TO_DB).map(([k, v]) => [v, k]),
);

const SHIPPING_MODE_TO_DB = {
  cold_truck: 'partner_truck',
  partner_truck: 'partner_truck',
  farm_own: 'farm_own',
  parcel: 'parcel',
  buyer_pickup: 'buyer_pickup',
};
const SHIPPING_MODE_FROM_DB = {
  partner_truck: 'cold_truck',
  farm_own: 'farm_own',
  parcel: 'parcel',
  buyer_pickup: 'buyer_pickup',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dynamicUuidMap = new Map();

function ensureUuid(id, staticMap = null) {
  if (id && UUID_REGEX.test(id)) return id;
  if (id && staticMap && staticMap[id]) return staticMap[id];
  if (id && dynamicUuidMap.has(id)) return dynamicUuidMap.get(id);
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });
  if (id) dynamicUuidMap.set(id, generated);
  return generated;
}

/* ==================== ROW MAPPERS (Data Dictionary <-> UI State) ==================== */

function mapProductFromDb(r) {
  const farm = r.farms || {};
  const species = r.shrimp_types || {};
  const images = Array.isArray(r.product_images) ? r.product_images : [];
  const primaryImg = images.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))[0]?.storage_path || 'assets/shrimp-a1.png';
  const sizeMin = Number(r.size_min || 45);
  const sizeMax = Number(r.size_max || 55);
  const harvestStart = r.harvest_from || '2026-12-20';
  const daysUntil = Math.max(0, Math.round((new Date(harvestStart) - new Date()) / 86400000));
  const publishedHoursAgo = r.published_at
    ? Math.max(0, Math.round((Date.now() - new Date(r.published_at).getTime()) / 3600000))
    : 24;

  return {
    id: r.id,
    farmerId: UUID_TO_USER_LOCAL[farm.owner_id] || farm.owner_id || 'u_farmer_01',
    farmId: r.farm_id,
    farmerName: farm.farm_name || 'ฟาร์มสมาชิก ShrimpMarket',
    farmerVerified: farm.verification_status === 'verified',
    provinceId: UUID_TO_LOCATION_CODE[farm.province_id] || 'chachoengsao',
    district: r.district || farm.district || 'บางปะกง',
    province: r.province || farm.province || 'ฉะเชิงเทรา',
    monthlyCapacityKg: Number(r.monthly_capacity_kg ?? farm.monthly_capacity_kg ?? 5000),
    completedDealsCount: Number(r.completed_deals_count ?? farm.completed_deals_count ?? 0),
    ratingAvg: Number(farm.rating_avg ?? 4.7),
    coldChainType: r.cold_chain_type === 'frozen' ? 'frozen' : (farm.cold_chain_type === 'frozen' ? 'frozen' : 'chilled'),
    pondName: r.harvest_plans?.notes || 'บ่อเลี้ยงมาตรฐาน',
    listingType: r.listing_kind || 'pre_harvest',
    speciesId: species.code || UUID_TO_SPECIES_CODE[r.shrimp_type_id] || 'whiteleg',
    sizeMinPcs: sizeMin,
    sizeMaxPcs: sizeMax,
    sizeLabel: r.shrimp_sizes?.label || `${sizeMin}–${sizeMax} ตัว/กก.`,
    estimatedVolumeKg: Number(r.available_qty_kg || 0),
    reservedKg: Number(r.reserved_qty_kg || 0),
    actualWeighedKg: r.harvest_plans?.actual_qty_kg != null ? Number(r.harvest_plans.actual_qty_kg) : null,
    farmPricePerKg: Number(r.price_per_kg || 0),
    moqKg: Number(r.min_order_kg || 100),
    splittable: r.can_split !== false,
    harvestDateStart: harvestStart,
    harvestDateEnd: r.harvest_to || harvestStart,
    daysUntilHarvest: daysUntil,
    isPromo: Boolean(r.is_promotion),
    promoPublishedHoursAgo: publishedHoursAgo,
    status: PRODUCT_STATUS_FROM_DB[r.status] || 'Published',
    shrimpImage: primaryImg,
    notes: r.description || '',
    is_sample: Boolean(r.is_sample),
  };
}

function mapProductToDb(l) {
  const id = ensureUuid(l.id, PRODUCT_LOCAL_TO_UUID);
  const farmId = l.farmId && UUID_REGEX.test(l.farmId)
    ? l.farmId
    : FARM_OWNER_TO_UUID[l.farmerId] || FARM_OWNER_TO_UUID.u_farmer_01;
  return {
    id,
    farm_id: farmId,
    shrimp_type_id: SPECIES_CODE_TO_UUID[l.speciesId] || SPECIES_CODE_TO_UUID.whiteleg,
    size_min: Number(l.sizeMinPcs || 45),
    size_max: Number(l.sizeMaxPcs || 55),
    listing_kind: l.listingType === 'ready_stock' ? 'ready_stock' : 'pre_harvest',
    is_estimate: l.listingType !== 'ready_stock',
    price_per_kg: Number(l.farmPricePerKg || 0),
    available_qty_kg: Number(l.estimatedVolumeKg || 0),
    reserved_qty_kg: Number(l.reservedKg || 0),
    min_order_kg: Number(l.moqKg || 1),
    can_split: l.splittable !== false,
    harvest_from: l.harvestDateStart || new Date().toISOString().slice(0, 10),
    harvest_to: l.harvestDateEnd || l.harvestDateStart || new Date().toISOString().slice(0, 10),
    selling_until: l.harvestDateEnd || l.harvestDateStart || new Date().toISOString().slice(0, 10),
    district: l.district || null,
    province: l.province || null,
    monthly_capacity_kg: l.monthlyCapacityKg != null ? Number(l.monthlyCapacityKg) : null,
    completed_deals_count: Number(l.completedDealsCount || 0),
    cold_chain_type: l.coldChainType === 'frozen' ? 'frozen' : 'chilled',
    is_promotion: Boolean(l.isPromo),
    description: l.notes || '',
    status: PRODUCT_STATUS_TO_DB[l.status] || 'published',
    published_at: new Date().toISOString(),
    is_sample: Boolean(l.is_sample),
    updated_at: new Date().toISOString(),
  };
}

function mapDealFromDb(r) {
  const farm = r.farms || {};
  const buyer = r.buyer || {};
  const species = r.shrimp_types || {};
  const rfq = r.rfq_requests || {};
  const quote = Array.isArray(r.shipping_quotes) && r.shipping_quotes.length > 0 ? r.shipping_quotes[0] : null;
  const pricePerKg = Number(r.price_per_kg || 0);
  const qtyKg = Number(r.qty_kg || 0);

  return {
    id: r.id,
    lotId: r.product_id,
    speciesId: species.code || UUID_TO_SPECIES_CODE[r.shrimp_type_id] || 'whiteleg',
    sizeLabel: rfq.size_min && rfq.size_max ? `${rfq.size_min}–${rfq.size_max} ตัว/กก.` : '45–55 ตัว/กก.',
    farmerId: UUID_TO_USER_LOCAL[farm.owner_id] || farm.owner_id || 'u_farmer_01',
    farmId: r.farm_id,
    farmerName: farm.farm_name || 'ฟาร์มสมาชิก ShrimpMarket',
    farmerPhone: farm.phone || '081-456-7890',
    farmerLine: farm.line_id || '@shrimpmarket_oa',
    buyerId: UUID_TO_USER_LOCAL[r.buyer_id] || r.buyer_id || 'u_buyer_pro',
    buyerName: buyer.display_name || 'ผู้ซื้อสมาชิก',
    buyerTier: r.buyer_id === USER_LOCAL_TO_UUID.u_buyer_pro ? 'pro' : 'free',
    buyerPhone: buyer.phone || '082-999-8877',
    originProvinceId: UUID_TO_LOCATION_CODE[farm.province_id] || 'chachoengsao',
    district: r.district || farm.district || '',
    province: r.province || farm.province || '',
    destinationProvinceId: UUID_TO_LOCATION_CODE[rfq.delivery_province_id] || 'bangkok',
    volumeKg: qtyKg,
    quotedPricePerKg: pricePerKg,
    estimatedLandedLow: Number((pricePerKg * 1.14).toFixed(2)),
    estimatedLandedHigh: Number((pricePerKg * 1.22).toFixed(2)),
    transportMode: SHIPPING_MODE_FROM_DB[r.shipping_mode] || 'cold_truck',
    coldChainType: r.cold_chain_type === 'frozen' ? 'frozen' : 'chilled',
    transporterName: quote?.shipping_providers?.name || 'รถห้องเย็นพันธมิตร',
    transportQuoteBaht: Number(quote?.transport_cost || 0),
    status: DEAL_STATUS_FROM_DB[r.status] || 'RFQ_Sent',
    actualWeighedKg: r.delivered_qty_kg != null ? Number(r.delivered_qty_kg) : null,
    actualReceivedKg: r.delivered_qty_kg != null ? Number(r.delivered_qty_kg) : null,
    recordedTempC: null,
    transitHours: Number(quote?.est_travel_hours || 2.0),
    actualLossPct: null,
    apdNumber: r.apd_no || '',
    reviewed: false,
    auditTrail: Array.isArray(r.deal_status_history)
      ? r.deal_status_history.map((h) => ({
          at: h.changed_at,
          from: DEAL_STATUS_FROM_DB[h.from_status] || h.from_status,
          to: DEAL_STATUS_FROM_DB[h.to_status] || h.to_status,
          actor: h.changed_by || 'system',
          note: h.reason || '',
        }))
      : [],
    is_sample: Boolean(r.is_sample),
  };
}

function mapDealToDb(d) {
  const id = ensureUuid(d.id, DEAL_LOCAL_TO_UUID);
  const buyerId = ensureUuid(d.buyerId, USER_LOCAL_TO_UUID);
  const farmId = d.farmId && UUID_REGEX.test(d.farmId)
    ? d.farmId
    : FARM_OWNER_TO_UUID[d.farmerId] || FARM_OWNER_TO_UUID.u_farmer_01;
  const productId = d.lotId ? ensureUuid(d.lotId, PRODUCT_LOCAL_TO_UUID) : null;
  const qtyKg = Number(d.volumeKg || 0);
  const pricePerKg = Number(d.quotedPricePerKg || 0);

  return {
    id,
    buyer_id: buyerId,
    farm_id: farmId,
    product_id: productId,
    shrimp_type_id: SPECIES_CODE_TO_UUID[d.speciesId] || SPECIES_CODE_TO_UUID.whiteleg,
    qty_kg: qtyKg,
    price_per_kg: pricePerKg,
    gmv: Number((qtyKg * pricePerKg).toFixed(2)),
    shipping_mode: SHIPPING_MODE_TO_DB[d.transportMode] || 'partner_truck',
    cold_chain_type: d.coldChainType === 'frozen' ? 'frozen' : 'chilled',
    district: d.district || null,
    province: d.province || null,
    delivered_qty_kg: d.actualReceivedKg ?? d.actualWeighedKg ?? null,
    apd_no: d.apdNumber || null,
    status: DEAL_STATUS_TO_DB[d.status] || 'pending_response',
    status_changed_at: new Date().toISOString(),
    is_sample: Boolean(d.is_sample),
    updated_at: new Date().toISOString(),
  };
}

function mapCrewBookingFromDb(b) {
  return {
    id: b.id,
    crewId: b.crew_id,
    crewName: b.crews?.name || 'ทีมจับกุ้งพันธมิตร',
    lotId: b.harvest_plan_id || b.deal_id || 'lot_001',
    farmerId: UUID_TO_USER_LOCAL[b.requested_by] || b.requested_by || 'u_farmer_01',
    farmerName: b.farms?.farm_name || 'ฟาร์มสมาชิก ShrimpMarket',
    harvestDate: b.work_date,
    estimatedVolumeKg: Number(b.qty_kg || 0),
    rateAmount: Number(b.agreed_rate || 0),
    status: BOOKING_STATUS_FROM_DB[b.status] || 'Pending',
    bookedAt: b.created_at,
    deadlineAt: b.respond_by,
    actualWeighing: null,
    is_sample: Boolean(b.is_sample),
  };
}

/* ==================== SUPABASE SYNC & REAL-TIME SUBSCRIPTION ==================== */

/**
 * ดึงรายชื่อจังหวัดทั้งหมดจากตาราง `public.provinces` ใน Supabase โดยตรง (เรียงตาม name_th ก-ฮ)
 * ใช้ province.id (UUID) เป็น value และ province.name_th เป็นข้อความแสดงผล
 */
export async function fetchProvincesFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return { ok: false, provinces: [] };
  try {
    const { data, error } = await client
      .from('provinces')
      .select('*')
      .order('name_th', { ascending: true });

    if (error || !Array.isArray(data) || data.length === 0) {
      return { ok: false, provinces: [], error: error?.message || 'empty_provinces' };
    }

    const localByName = new Map(THAILAND_PROVINCES.map((p) => [p.nameTh, p]));
    const pilotNames = new Set(['ฉะเชิงเทรา', 'ชลบุรี', 'ระยอง']);

    const mapped = data
      .filter((row) => row && row.id && (row.name_th || row.nameTh))
      .map((row) => {
        const nameTh = String(row.name_th || row.nameTh).trim();
        const ref = localByName.get(nameTh);
        return {
          id: String(row.id), // UUID จริงจากตาราง public.provinces
          uuid: String(row.id),
          code: row.code || ref?.id || String(row.id),
          nameTh,
          name_th: nameTh,
          region: row.region || ref?.region || 'กลาง',
          isPilot: pilotNames.has(nameTh),
          lat: Number.isFinite(Number(row.lat)) ? Number(row.lat) : (ref?.lat ?? 13.7563),
          lng: Number.isFinite(Number(row.lng)) ? Number(row.lng) : (ref?.lng ?? 100.5018),
          fromSupabase: true,
        };
      })
      .sort((a, b) => a.name_th.localeCompare(b.name_th, 'th'));

    if (mapped.length > 0) {
      const state = getState();
      state.provinces = mapped;
      saveState(state);
    }

    return { ok: true, provinces: mapped };
  } catch (err) {
    return { ok: false, provinces: [], error: String(err?.message || err) };
  }
}

export async function syncFromSupabase() {
  const client = getSupabaseClient();
  if (!client) {
    syncStatus = 'local_fallback';
    return { ok: false, mode: 'local_fallback' };
  }
  try {
    const [provincesRes, productsRes, dealsRes, bookingsRes] = await Promise.all([
      fetchProvincesFromSupabase(),
      client
        .from('products')
        .select('*, farms(farm_name, owner_id, province_id, district, province, monthly_capacity_kg, completed_deals_count, rating_avg, cold_chain_type, verification_status), shrimp_types(code, name_th), shrimp_sizes(label), product_images(storage_path, sort_order), harvest_plans(notes, actual_qty_kg)')
        .order('created_at', { ascending: false }),
      client
        .from('deals')
        .select('*, farms(farm_name, owner_id, province_id, district, province, phone, line_id), buyer:users!deals_buyer_id_fkey(display_name, phone), shrimp_types(code), rfq_requests(size_min, size_max, delivery_province_id), deal_status_history(from_status, to_status, changed_by, reason, changed_at), shipping_quotes(transport_cost, est_travel_hours, shipping_providers(name))')
        .order('created_at', { ascending: false }),
      client
        .from('crew_bookings')
        .select('*, crews(name), farms(farm_name)')
        .order('created_at', { ascending: false }),
    ]);

    if (productsRes.error && dealsRes.error && !provincesRes.ok) {
      syncStatus = 'local_fallback';
      return { ok: false, mode: 'local_fallback', error: productsRes.error.message };
    }

    const state = getState();
    let updated = Boolean(provincesRes.ok);

    // ผสานข้อมูลจริง (is_sample = false) จาก Supabase เข้ากับแคตตาล็อกตัวอย่าง เพื่อไม่ให้ลบสินค้าตัวอย่าง 14 รายการ
    if (!productsRes.error && Array.isArray(productsRes.data) && productsRes.data.length > 0) {
      const realRemoteLots = productsRes.data.filter((r) => !r.is_sample).map(mapProductFromDb);
      if (realRemoteLots.length > 0) {
        const localSample = state.lots.filter((l) => l.is_sample);
        state.lots = [...realRemoteLots, ...localSample];
        updated = true;
      }
    }
    if (!dealsRes.error && Array.isArray(dealsRes.data) && dealsRes.data.length > 0) {
      const realRemoteDeals = dealsRes.data.filter((r) => !r.is_sample).map(mapDealFromDb);
      if (realRemoteDeals.length > 0) {
        const localSample = state.deals.filter((d) => d.is_sample);
        state.deals = [...realRemoteDeals, ...localSample];
        updated = true;
      }
    }
    if (!bookingsRes.error && Array.isArray(bookingsRes.data) && bookingsRes.data.length > 0) {
      const realRemoteBookings = bookingsRes.data.filter((r) => !r.is_sample).map(mapCrewBookingFromDb);
      if (realRemoteBookings.length > 0) {
        const localSample = state.crewBookings.filter((b) => b.is_sample);
        state.crewBookings = [...realRemoteBookings, ...localSample];
        updated = true;
      }
    }

    if (updated) saveState(state);
    syncStatus = 'connected';
    return { ok: true, mode: 'supabase', updated };
  } catch (err) {
    syncStatus = 'local_fallback';
    return { ok: false, mode: 'local_fallback', error: String(err?.message || err) };
  }
}

/**
 * Subscribe to Supabase Real-time changes across Data Dictionary tables:
 * `products`, `rfq_requests`, `deals`, `crew_bookings`, `shipping_quotes`, `qc_records`
 */
export function subscribeToRealtimeChanges(onChange) {
  const client = getSupabaseClient();
  if (!client) return null;

  if (realtimeChannel) {
    try { client.removeChannel(realtimeChannel); } catch {}
    realtimeChannel = null;
  }

  syncStatus = 'connecting';
  const watchedTables = ['products', 'rfq_requests', 'deals', 'crew_bookings', 'shipping_quotes', 'qc_records', 'notifications', 'moc_shrimp_prices'];
  let channel = client.channel('public-changes');
  for (const table of watchedTables) {
    channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, async (payload) => {
      if (table !== 'moc_shrimp_prices') {
        await syncFromSupabase();
      }
      if (typeof onChange === 'function') onChange(table, payload);
    });
  }

  realtimeChannel = channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') syncStatus = 'connected';
  });

  return realtimeChannel;
}

/* ==================== CRUD OPERATIONS (Local + Supabase Dual-Write) ==================== */

export function getLots(filters = {}) {
  const state = getState();
  const { speciesId = 'all', provinceId = 'all', search = '' } = filters;
  return state.lots.filter((lot) => {
    if (speciesId !== 'all' && lot.speciesId !== speciesId) return false;
    if (provinceId !== 'all' && lot.provinceId !== provinceId) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (!`${lot.farmerName} ${lot.sizeLabel} ${lot.pondName}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

export function createLot(farmerUser, payload) {
  const res = createLotListing(farmerUser, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const dbRow = mapProductToDb(res.lot);
      client.from('products').upsert([dbRow]).then(() => {
        if (res.lot.shrimpImage) {
          client.from('product_images').insert([{
            product_id: dbRow.id,
            storage_path: res.lot.shrimpImage,
            sort_order: 0,
          }]).then(() => {}).catch(() => {});
        }
      }).catch(() => {});
    }
  }
  return res;
}

export function createRFQ(buyerUser, payload) {
  const res = sendRfq(buyerUser, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const d = res.deal;
      const rfqId = ensureUuid(`rfq_${d.id}`);
      const buyerUuid = ensureUuid(d.buyerId, USER_LOCAL_TO_UUID);
      const farmUuid = FARM_OWNER_TO_UUID[d.farmerId] || FARM_OWNER_TO_UUID.u_farmer_01;
      const productUuid = d.lotId ? ensureUuid(d.lotId, PRODUCT_LOCAL_TO_UUID) : null;
      const speciesUuid = SPECIES_CODE_TO_UUID[d.speciesId] || SPECIES_CODE_TO_UUID.whiteleg;
      const destProvUuid = LOCATION_CODE_TO_UUID[d.destinationProvinceId] || LOCATION_CODE_TO_UUID.bangkok;

      client.from('rfq_requests').upsert([{
        id: rfqId,
        buyer_id: buyerUuid,
        farm_id: farmUuid,
        product_id: productUuid,
        shrimp_type_id: speciesUuid,
        size_min: 45,
        size_max: 55,
        qty_kg: Number(d.volumeKg || 0),
        needed_date: payload?.neededDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        delivery_province_id: destProvUuid,
        status: 'submitted',
        is_sample: false,
      }]).then(() => {
        const dealRow = mapDealToDb(d);
        dealRow.rfq_id = rfqId;
        client.from('deals').upsert([dealRow]).then(() => {}).catch(() => {});
        // อัปเดตยอดจองสต็อก (Reserved Stock) ในตาราง products
        const lot = getState().lots.find((l) => l.id === d.lotId);
        if (lot && productUuid) {
          client.from('products')
            .update({ reserved_qty_kg: Number(lot.reservedKg || 0), updated_at: new Date().toISOString() })
            .eq('id', productUuid)
            .then(() => {}).catch(() => {});
        }
        // ส่งการแจ้งเตือน Real-time ไปยังตาราง notifications ของฟาร์มเจ้าของล็อต
        const farmerUuid = ensureUuid(d.farmerId || 'u_farmer_01', USER_LOCAL_TO_UUID);
        client.from('notifications').insert([{
          user_id: farmerUuid,
          type: 'new_order',
          title: `คำสั่งซื้อใหม่จาก ${d.buyerName}`,
          body: `${d.buyerName} ส่งคำสั่งซื้อ ${d.sizeLabel} จำนวน ${d.volumeKg} กก.`,
          link_path: '#order_alerts',
          channel: 'in_app',
        }]).then(() => {}).catch(() => {});
      }).catch(() => {});
    }
  }
  return res;
}

export function updateDealStatus(actorUser, dealId, nextStatus, details = {}) {
  const prevDeal = getState().deals.find((x) => x.id === dealId);
  const prevStatus = prevDeal?.status || null;
  const res = transitionDealStatus(actorUser, dealId, nextStatus, details);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const dealRow = mapDealToDb(res.deal);
      client.from('deals').upsert([dealRow]).then(() => {
        client.from('deal_status_history').insert([{
          deal_id: dealRow.id,
          from_status: prevStatus ? (DEAL_STATUS_TO_DB[prevStatus] || 'pending_response') : null,
          to_status: DEAL_STATUS_TO_DB[nextStatus] || 'pending_response',
          changed_by: ensureUuid(actorUser?.id || 'u_admin_01', USER_LOCAL_TO_UUID),
          reason: details.note || '',
        }]).then(() => {}).catch(() => {});

        // แจ้งเตือนกลับไปยังผู้ซื้อใน Supabase notifications เมื่อฟาร์มยืนยันรับออเดอร์หรืออัปเดตสถานะ
        if (['Quoted', 'Confirmed', 'Harvest_In_Progress', 'Packing_Ready', 'In_Transit', 'Delivered'].includes(nextStatus)) {
          const buyerUuid = ensureUuid(res.deal.buyerId || 'u_buyer_pro', USER_LOCAL_TO_UUID);
          client.from('notifications').insert([{
            user_id: buyerUuid,
            type: `deal_${nextStatus.toLowerCase()}`,
            title: nextStatus === 'Confirmed' ? 'ฟาร์มยืนยันรับออเดอร์แล้ว' : `อัปเดตสถานะออเดอร์ ${res.deal.id}`,
            body: `ฟาร์ม ${res.deal.farmerName} อัปเดตคำสั่งซื้อ ${res.deal.id} เป็นสถานะ ${nextStatus}`,
            link_path: '#deals',
            channel: 'in_app',
          }]).then(() => {}).catch(() => {});
        }
      }).catch(() => {});

      const lot = getState().lots.find((l) => l.id === res.deal.lotId);
      if (lot) {
        client.from('products')
          .update({ reserved_qty_kg: Number(lot.reservedKg || 0), updated_at: new Date().toISOString() })
          .eq('id', ensureUuid(lot.id, PRODUCT_LOCAL_TO_UUID))
          .then(() => {}).catch(() => {});
      }
    }
  }
  return res;
}

export function createWorkforceBooking(farmerUser, payload) {
  const res = bookCrewForLot(farmerUser, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const b = res.booking;
      client.from('crew_bookings').upsert([{
        id: ensureUuid(b.id, BOOKING_LOCAL_TO_UUID),
        crew_id: ensureUuid(b.crewId, CREW_LOCAL_TO_UUID),
        farm_id: FARM_OWNER_TO_UUID[b.farmerId] || FARM_OWNER_TO_UUID.u_farmer_01,
        requested_by: ensureUuid(farmerUser?.id || b.farmerId, USER_LOCAL_TO_UUID),
        work_date: b.harvestDate || new Date().toISOString().slice(0, 10),
        task: 'harvest',
        qty_kg: Number(b.estimatedVolumeKg || 0),
        rate_type: 'per_round',
        agreed_rate: Number(b.rateAmount || 0),
        status: BOOKING_STATUS_TO_DB[b.status] || 'requested',
        respond_by: b.deadlineAt || new Date(Date.now() + 24 * 3600000).toISOString(),
        is_sample: false,
      }]).then(() => {}).catch(() => {});
    }
  }
  return res;
}

export function saveHarvestWeighing(crewUser, bookingId, payload) {
  const res = recordHarvestActualWeighing(crewUser, bookingId, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const bookingUuid = ensureUuid(bookingId, BOOKING_LOCAL_TO_UUID);
      client.from('crew_bookings')
        .update({ status: 'completed', responded_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', bookingUuid)
        .then(() => {}).catch(() => {});

      client.from('qc_records').insert([{
        stage: 'sorting',
        recorded_by: ensureUuid(crewUser?.id || 'u_crew_01', USER_LOCAL_TO_UUID),
        weight_kg: Number(res.booking.actualWeighing?.actualKg || 0),
        size_breakdown: { actual_size_pcs: res.booking.actualWeighing?.actualSizePcs || null },
        notes: res.booking.actualWeighing?.notes || '',
        quality_pass: true,
      }]).then(() => {}).catch(() => {});
    }
  }
  return res;
}

export function saveTransportQuote(providerUser, dealId, payload) {
  const res = submitTransportQuote(providerUser, dealId, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const dealUuid = ensureUuid(dealId, DEAL_LOCAL_TO_UUID);
      client.from('shipping_quotes').insert([{
        provider_id: ensureUuid(providerUser?.id || 'u_transport_01', PROVIDER_LOCAL_TO_UUID),
        deal_id: dealUuid,
        origin_location_id: LOCATION_CODE_TO_UUID[res.deal.originProvinceId] || LOCATION_CODE_TO_UUID.chachoengsao,
        destination_location_id: LOCATION_CODE_TO_UUID[res.deal.destinationProvinceId] || LOCATION_CODE_TO_UUID.bangkok,
        weight_kg: Number(res.deal.volumeKg || 0),
        transport_cost: Number(res.deal.transportQuoteBaht || 0),
        temperature_requirement: res.deal.recordedTempC != null ? `${res.deal.recordedTempC}°C` : '2-8°C',
        is_estimate: false,
        status: 'sent',
      }]).then(() => {}).catch(() => {});

      client.from('deals').upsert([mapDealToDb(res.deal)]).then(() => {}).catch(() => {});
    }
  }
  return res;
}

/**
 * สมัครสมาชิกใหม่ (ฝั่ง local state — การบันทึก Supabase public.users + public.user_roles จะ await ผ่าน persistUserAndRoleToSupabase)
 */
export function registerUser(payload) {
  return registerAccount(payload);
}

/**
 * บันทึกเหตุการณ์ความปลอดภัยหรือการกระทำของแอดมินลงตาราง `admin_logs` ใน Supabase
 */
export function logAdminEventToSupabase(actorId, action, entity, detail) {
  const client = getSupabaseClient();
  if (!client) return;
  const actorUuid = actorId ? ensureUuid(actorId, USER_LOCAL_TO_UUID) : null;
  client.from('admin_logs').insert([{
    actor_id: actorUuid,
    action: String(action || 'ADMIN_ACTION'),
    entity: String(entity || 'system'),
    after_data: { detail: String(detail || '') },
  }]).then(() => {}).catch(() => {});
}

/**
 * ตอบรับหรือปฏิเสธคำขอจองทีมคนงาน และอัปเดตลงตาราง `crew_bookings`
 */
export function saveCrewBookingResponse(crewUser, bookingId, decision) {
  const res = respondCrewBooking(crewUser, bookingId, decision);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const dbStatus = decision === 'Accepted' || decision === true ? 'accepted' : 'declined';
      client.from('crew_bookings')
        .update({
          status: dbStatus,
          responded_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', ensureUuid(bookingId, BOOKING_LOCAL_TO_UUID))
        .then(() => {}).catch(() => {});
    }
  }
  return res;
}

/**
 * บันทึกรีวิวแยก 3 ฝั่ง (ฟาร์ม / ทีมคนงาน / ผู้ขนส่ง) ลงตาราง `reviews` ใน Supabase
 */
export function saveDealReview(buyerUser, dealId, payload) {
  const res = submitDealThreePartReview(buyerUser, dealId, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const dealUuid = ensureUuid(dealId, DEAL_LOCAL_TO_UUID);
      const reviewerUuid = ensureUuid(buyerUser?.id || 'u_buyer_pro', USER_LOCAL_TO_UUID);
      const rows = [
        { deal_id: dealUuid, reviewer_id: reviewerUuid, reviewee_type: 'farm', overall_rating: Number(payload.farmScore || 5), product_quality: Number(payload.farmScore || 5), comment: payload.comment || '' },
        { deal_id: dealUuid, reviewer_id: reviewerUuid, reviewee_type: 'crew', overall_rating: Number(payload.crewScore || 5), comment: payload.comment || '' },
        { deal_id: dealUuid, reviewer_id: reviewerUuid, reviewee_type: 'transport_provider', overall_rating: Number(payload.transportScore || 5), delivery_rating: Number(payload.transportScore || 5), comment: payload.comment || '' },
      ];
      client.from('reviews').insert(rows).then(() => {}).catch(() => {});
    }
  }
  return res;
}

/**
 * อนุมัติป้าย Verified ฟาร์ม พร้อมอัปเดตตาราง `farms` และ `admin_logs`
 */
export function saveFarmApproval(adminUser, farmerId) {
  const res = approveFarmVerification(adminUser, farmerId);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const farmUuid = FARM_OWNER_TO_UUID[farmerId];
      if (farmUuid) {
        client.from('farms')
          .update({
            verification_status: 'verified',
            verified_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', farmUuid)
          .then(() => {}).catch(() => {});
      }
      logAdminEventToSupabase(adminUser?.id, 'APPROVE_FARM_VERIFIED', 'farms', `farmerId=${farmerId}`);
    }
  }
  return res;
}

/**
 * ปรับสิทธิ์ Buyer Free / Buyer Pro พร้อมบันทึกลง `admin_logs`
 */
export function saveBuyerProTier(adminUser, buyerId, tier) {
  const res = setBuyerProTier(adminUser, buyerId, tier);
  if (res.ok) {
    logAdminEventToSupabase(adminUser?.id, 'SET_BUYER_TIER', 'subscriptions', `buyerId=${buyerId} -> ${tier}`);
  }
  return res;
}

/**
 * อัปเดตราคากลางอ้างอิงลงตาราง `price_history` และ `admin_logs`
 */
export function saveReferencePrice(adminUser, refId, newPrice) {
  const res = updateReferencePrice(adminUser, refId, newPrice);
  if (res.ok) {
    const state = getState();
    const row = state.referencePrices.find((r) => r.id === refId);
    const client = getSupabaseClient();
    if (client && row) {
      client.from('price_history').insert([{
        price_kind: 'market_reference',
        shrimp_type_id: SPECIES_CODE_TO_UUID[row.speciesId] || SPECIES_CODE_TO_UUID.whiteleg,
        size_label: row.sizeLabel,
        price_avg: Number(row.refPricePerKg),
        price_date: row.date || new Date().toISOString().slice(0, 10),
        is_sample: false,
      }]).then(() => {}).catch(() => {});
      logAdminEventToSupabase(adminUser?.id, 'UPDATE_REF_PRICE', 'price_history', `${row.sizeLabel}: ${row.refPricePerKg} บ./กก.`);
    }
  }
  return res;
}

/**
 * บันทึกค่าพารามิเตอร์ระบบ (เฉพาะ Super Admin) ลง `system_settings` และ `admin_logs`
 */
export function saveSystemSettings(superAdminUser, payload) {
  const res = updateSystemSettings(superAdminUser, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      const entries = Object.entries(res.settings).map(([key, value]) => ({
        key,
        value,
        updated_at: new Date().toISOString(),
      }));
      client.from('system_settings').upsert(entries).then(() => {}).catch(() => {});
      logAdminEventToSupabase(superAdminUser?.id, 'UPDATE_SYSTEM_SETTINGS', 'system_settings', JSON.stringify(payload));
    }
  }
  return res;
}

/**
 * ชำระเงินและเปิดสิทธิ์สมาชิก Buyer Pro ผ่านระบบทันที พร้อมบันทึกลง Supabase
 */
export function payBuyerProInDb(buyerUser, payload) {
  const res = payAndActivateBuyerPro(buyerUser, payload);
  if (res.ok && res.receipt) {
    const client = getSupabaseClient();
    if (client) {
      const userUuid = ensureUuid(buyerUser?.id || 'u_buyer_free', USER_LOCAL_TO_UUID);
      client.from('notifications').insert([{
        user_id: userUuid,
        type: 'pro_activated',
        title: 'เปิดสิทธิ์สมาชิก Buyer Pro สำเร็จ',
        body: `ชำระเงิน ${res.receipt.amount} บาท (${res.receipt.method}) เลขที่อ้างอิง ${res.receipt.referenceNo}`,
        link_path: '#pro_upgrade',
        channel: 'in_app',
      }]).then(() => {}).catch(() => {});
      logAdminEventToSupabase(buyerUser?.id, 'PRO_SELF_PAYMENT', 'payments_records', `amount=${res.receipt.amount} ref=${res.receipt.referenceNo}`);
    }
  }
  return res;
}

export function getReferencePrices() {
  return getState().referencePrices;
}

export function getDeals() {
  return getState().deals;
}

export function getCrewsInDb(filters = {}) {
  return searchCrews(getState(), filters);
}

/**
 * อัปเดตข้อมูลโปรไฟล์ฟาร์ม (ชื่อฟาร์ม, อำเภอ, จังหวัด, กำลังการผลิต/เดือน, APD, ประเภทขนส่ง)
 * บันทึกลง local store (พร้อมซิงก์ล็อตของฟาร์ม) และ dual-write ไปยัง Supabase (`farms`, `farm_verifications`, `products`)
 */
export function updateFarmProfileInDb(farmerUser, patch = {}) {
  const res = updateFarmProfile(farmerUser, patch);
  if (res.ok && res.user) {
    const farm = res.farm || res.user;
    const client = getSupabaseClient();
    if (client) {
      const ownerId = farm.id || farmerUser?.id || 'u_farmer_01';
      const farmUuid = FARM_OWNER_TO_UUID[ownerId] || ensureUuid(`farm_${ownerId}`);
      const ownerUuid = ensureUuid(ownerId, USER_LOCAL_TO_UUID);
      const provUuid = LOCATION_CODE_TO_UUID[farm.provinceId] || LOCATION_CODE_TO_UUID.chachoengsao;
      const nowIso = new Date().toISOString();

      client.from('farms').upsert([{
        id: farmUuid,
        owner_id: ownerUuid,
        farm_name: farm.name,
        owner_name: farm.contactName || farm.name,
        phone: farm.phone || null,
        line_id: farm.lineId || null,
        province_id: provUuid,
        district: farm.district || null,
        province: farm.province || null,
        monthly_capacity_kg: Number(farm.monthlyCapacityKg || 0),
        completed_deals_count: Number(farm.completedDealsCount || 0),
        cold_chain_type: farm.coldChainType === 'frozen' ? 'frozen' : 'chilled',
        updated_at: nowIso,
      }]).then(() => {
        if (farm.apdSubmission && (farm.apdSubmission.jorsorkor13 || farm.apdSubmission.sampleApdNo)) {
          client.from('farm_verifications').upsert([{
            farm_id: farmUuid,
            registration_no: farm.apdSubmission.jorsorkor13 || null,
            sample_apd_no: farm.apdSubmission.sampleApdNo || null,
          }]).then(() => {}).catch(() => {});
        }
        client.from('products')
          .update({
            district: farm.district || null,
            province: farm.province || null,
            monthly_capacity_kg: Number(farm.monthlyCapacityKg || 0),
            updated_at: nowIso,
          })
          .eq('farm_id', farmUuid)
          .then(() => {}).catch(() => {});
      }).catch(() => {});

      logAdminEventToSupabase(
        ownerId,
        'UPDATE_FARM_PROFILE',
        'farms',
        `${farm.name} (${farm.district || '-'}, ${farm.province || '-'}) capacity=${farm.monthlyCapacityKg || 0}kg/mo`,
      );
    }
  }
  return res;
}

/**
 * รับสมัครทีมแรงงานจับ-คัด-แพ็กใหม่ และบันทึกลงตาราง `crews` + `crew_service_areas` ใน Supabase ทันที
 */
export function submitWorkerApplicationInDb(payload = {}) {
  const res = submitWorkerApplication(payload);
  if (res.ok && res.crew) {
    const c = res.crew;
    const client = getSupabaseClient();
    if (client) {
      const crewUuid = ensureUuid(c.id, CREW_LOCAL_TO_UUID);
      const provUuid = LOCATION_CODE_TO_UUID[c.provinceId] || LOCATION_CODE_TO_UUID.chachoengsao;
      const skillsArr = Array.isArray(c.skills) ? c.skills : [];
      const skillText = skillsArr.join(' ').toLowerCase();
      const canHarvest = skillText.includes('จับ') || skillText.includes('harvest') || skillText.includes('catch');
      const canSort = skillText.includes('คัด') || skillText.includes('sort');
      const canPack = skillText.includes('แพ็ก') || skillText.includes('pack');
      const dbRateType = c.rateType === 'daily'
        ? 'daily_per_person'
        : c.rateType === 'per_kg'
          ? 'per_kg'
          : 'per_round';
      const rateNum = Number(c.rateAmount || 0);
      const primaryDistrict = c.district || (Array.isArray(c.districts) && c.districts[0]) || null;

      client.from('crews').upsert([{
        id: crewUuid,
        name: c.teamName,
        crew_type: 'hired_team',
        leader_phone: c.phone || null,
        district: primaryDistrict,
        province: c.province || null,
        headcount: Math.max(1, Number(c.headcount || 1)),
        can_harvest: canHarvest,
        can_sort: canSort,
        can_pack: canPack,
        has_equipment: Boolean(c.equipment),
        rate_type: dbRateType,
        rate_min: rateNum,
        rate_max: rateNum,
        verification_status: 'pending',
        is_sample: false,
        updated_at: new Date().toISOString(),
      }]).then(() => {
        client.from('crew_service_areas').upsert([{
          crew_id: crewUuid,
          location_id: provUuid,
        }]).then(() => {}).catch(() => {});

        client.from('notifications').insert([{
          user_id: USER_LOCAL_TO_UUID.u_admin_01,
          type: 'worker_application',
          title: `สมัครทีมแรงงานใหม่: ${c.teamName}`,
          body: `${c.leaderName} (${c.headcount} คน) พื้นที่ ${primaryDistrict || '-'} ${c.province || c.provinceId}`,
          link_path: '#crews',
          channel: 'in_app',
        }]).then(() => {}).catch(() => {});
      }).catch(() => {});
    }
  }
  return res;
}

/* ==================== MOC WHITELEG SHRIMP PRICES (40-80 PCS/KG) ==================== */

const MOC_TARGET_SIZES = [40, 50, 60, 70, 80];

function normalizeMocPriceRows(rawRows) {
  if (!Array.isArray(rawRows) || !rawRows.length) return [];
  // หา price_date ล่าสุด (รองรับทั้งข้อมูลที่เรียง ascending และ descending)
  const latestDate = rawRows.reduce((maxDate, r) => {
    const d = String(r?.price_date || '').slice(0, 10);
    return d && d > maxDate ? d : maxDate;
  }, '') || DEFAULT_LIVE_WHITELEG_PRICES.priceDate;
  const sameDay = rawRows.filter((r) => !r.price_date || String(r.price_date).slice(0, 10) === latestDate);
  const bySize = new Map();
  for (const r of sameDay) {
    const sz = Number(r.size_pcs_per_kg);
    if (!MOC_TARGET_SIZES.includes(sz)) continue;
    bySize.set(sz, {
      price_date: String(r.price_date || latestDate).slice(0, 10),
      species_id: 'whiteleg',
      species_name: r.species_name || 'กุ้งขาวแวนนาไม',
      size_pcs_per_kg: sz,
      size_label: r.size_label || `${sz} ตัว/กก.`,
      retail_min: Number(r.retail_min ?? r.retail_avg ?? 0),
      retail_max: Number(r.retail_max ?? r.retail_avg ?? 0),
      retail_avg: Number(r.retail_avg ?? 0),
      wholesale_min: Number(r.wholesale_min ?? r.wholesale_avg ?? 0),
      wholesale_max: Number(r.wholesale_max ?? r.wholesale_avg ?? 0),
      wholesale_avg: Number(r.wholesale_avg ?? 0),
      source: r.source || 'mex.moc.go.th',
      is_fallback: Boolean(r.is_fallback),
      updated_at: r.updated_at || new Date().toISOString(),
    });
  }
  return MOC_TARGET_SIZES.map((sz) => bySize.get(sz)).filter(Boolean);
}

function normalizeAllMocHistoryRows(rawRows) {
  if (!Array.isArray(rawRows) || !rawRows.length) return [];
  const dedup = new Map();
  for (const r of rawRows) {
    const sz = Number(r.size_pcs_per_kg);
    if (!MOC_TARGET_SIZES.includes(sz)) continue;
    const pDate = String(r.price_date || DEFAULT_LIVE_WHITELEG_PRICES.priceDate).slice(0, 10);
    const key = `${pDate}::${sz}`;
    if (dedup.has(key)) continue;
    dedup.set(key, {
      price_date: pDate,
      species_id: 'whiteleg',
      species_name: r.species_name || 'กุ้งขาวแวนนาไม',
      size_pcs_per_kg: sz,
      size_label: r.size_label || `${sz} ตัว/กก.`,
      retail_min: Number(r.retail_min ?? r.retail_avg ?? 0),
      retail_max: Number(r.retail_max ?? r.retail_avg ?? 0),
      retail_avg: Number(r.retail_avg ?? 0),
      wholesale_min: Number(r.wholesale_min ?? r.wholesale_avg ?? 0),
      wholesale_max: Number(r.wholesale_max ?? r.wholesale_avg ?? 0),
      wholesale_avg: Number(r.wholesale_avg ?? 0),
      source: r.source || 'mex.moc.go.th',
      is_fallback: Boolean(r.is_fallback),
      updated_at: r.updated_at || new Date().toISOString(),
    });
  }
  return Array.from(dedup.values()).sort(
    (a, b) => a.price_date.localeCompare(b.price_date) || a.size_pcs_per_kg - b.size_pcs_per_kg
  );
}

/**
 * ดึงราคากุ้งขาวแวนนาไม (40, 50, 60, 70, 80 ตัว/กก.) ทั้งวันล่าสุดและประวัติรายวันทั้งหมด
 * จากตาราง public.moc_shrimp_prices ใน Supabase โดยตรง
 */
export async function fetchLiveMocPricesFromSupabase() {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      fromSupabase: false,
      ...DEFAULT_LIVE_WHITELEG_PRICES,
      historyRows: DEFAULT_LIVE_WHITELEG_PRICES.rows,
    };
  }
  try {
    // แยกคำสั่งดึงข้อมูลออกเป็น 2 ส่วนชัดเจน เพื่อป้องกัน PostgREST 1000-row cap ตัดแถววันล่าสุดทิ้ง:
    // 1) ดึงเฉพาะแถวที่มี price_date ล่าสุดในฐานข้อมูล (สำหรับล็อก "ราคากลางล่าสุด")
    // 2) ดึงข้อมูลย้อนหลังตั้งแต่ปี 2024 เพื่อใช้สร้างกราฟและคำนวณช่วงราคา Min–Max
    const [latestRes, historyRes] = await Promise.all([
      client
        .from('moc_shrimp_prices')
        .select('*')
        .eq('species_id', 'whiteleg')
        .in('size_pcs_per_kg', MOC_TARGET_SIZES)
        .order('price_date', { ascending: false })
        .order('size_pcs_per_kg', { ascending: true })
        .limit(5),
      client
        .from('moc_shrimp_prices')
        .select('*')
        .eq('species_id', 'whiteleg')
        .in('size_pcs_per_kg', MOC_TARGET_SIZES)
        .gte('price_date', '2024-01-01')
        .order('price_date', { ascending: false })
        .order('size_pcs_per_kg', { ascending: true })
        .limit(1000),
    ]);

    const latestData = Array.isArray(latestRes.data) ? latestRes.data : [];
    const historyData = Array.isArray(historyRes.data) ? historyRes.data : [];

    if ((latestRes.error && historyRes.error) || (!latestData.length && !historyData.length)) {
      return {
        ok: false,
        fromSupabase: false,
        error: latestRes.error?.message || historyRes.error?.message || 'ไม่พบข้อมูลในตาราง moc_shrimp_prices',
        ...DEFAULT_LIVE_WHITELEG_PRICES,
        historyRows: DEFAULT_LIVE_WHITELEG_PRICES.rows,
      };
    }

    const rows = normalizeMocPriceRows(latestData.length ? latestData : historyData);
    const historyRows = normalizeAllMocHistoryRows(historyData.length ? historyData : latestData);
    if (!rows.length) {
      return {
        ok: false,
        fromSupabase: false,
        ...DEFAULT_LIVE_WHITELEG_PRICES,
        historyRows: DEFAULT_LIVE_WHITELEG_PRICES.rows,
      };
    }

    return {
      ok: true,
      fromSupabase: true,
      priceDate: rows[0].price_date,
      updatedAt: rows[0].updated_at,
      source: rows[0].source || 'mex.moc.go.th',
      isFallback: Boolean(rows[0].is_fallback),
      rows,
      historyRows,
    };
  } catch (err) {
    return {
      ok: false,
      fromSupabase: false,
      error: String(err?.message || err),
      ...DEFAULT_LIVE_WHITELEG_PRICES,
      historyRows: DEFAULT_LIVE_WHITELEG_PRICES.rows,
    };
  }
}

/**
 * สั่งอัปเดตราคากุ้งขาวแวนนาไมวันนี้จาก mex.moc.go.th ผ่าน Netlify Function (/.netlify/functions/sync-moc-prices)
 * และบันทึกลงตาราง moc_shrimp_prices ใน Supabase โดยไม่ทับข้อมูลย้อนหลังของวันก่อนหน้า
 */
export async function syncLiveMocPricesFromSource() {
  if (typeof fetch === 'function') {
    try {
      const res = await fetch('/.netlify/functions/sync-moc-prices', {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const payload = await res.json();
        if (payload && payload.ok && Array.isArray(payload.rows) && payload.rows.length > 0) {
          const rows = normalizeMocPriceRows(payload.rows);
          // โหลดประวัติรายวันทั้งหมดจาก Supabase อีกครั้งเพื่อให้กราฟแสดงครบทุกวันรวมวันนี้
          const fullDb = await fetchLiveMocPricesFromSupabase();
          const historyRows =
            fullDb.ok && Array.isArray(fullDb.historyRows) && fullDb.historyRows.length > 0
              ? fullDb.historyRows
              : normalizeAllMocHistoryRows(payload.rows);
          if (rows.length > 0) {
            return {
              ok: true,
              fromSupabase: Boolean(payload.savedToSupabase || payload.source === 'supabase_cached' || fullDb.ok),
              savedToSupabase: Boolean(payload.savedToSupabase),
              fallbackUsed: Boolean(payload.fallbackUsed),
              priceDate: payload.priceDate || rows[0].price_date,
              updatedAt: payload.updatedAt || rows[0].updated_at,
              source: payload.source || 'mex.moc.go.th',
              isFallback: Boolean(payload.fallbackUsed),
              rows,
              historyRows,
            };
          }
        }
      }
    } catch {
      // Fallback ไปอ่านราคาล่าสุดจาก Supabase โดยตรง
    }
  }

  const dbFallback = await fetchLiveMocPricesFromSupabase();
  return {
    ...dbFallback,
    fallbackUsed: true,
    endpointUnavailable: true,
  };
}


/**
 * บันทึกข้อมูลลงทะเบียนเพิ่มเติมของผู้ใช้ LINE ลง Supabase (public.users + public.user_roles + public.admin_logs)
 * ผ่าน Netlify Function (/.netlify/functions/line-complete-registration) พร้อม fallback ตรงเข้า Supabase Client
 */
export async function saveLineOnboardingToSupabase(payload = {}) {
  const reqBody = {
    line_user_id: payload.lineUserId || payload.lineId || '',
    display_name: payload.name || payload.displayName || '',
    role: payload.role || '',
    phone: payload.phone || '',
    email: payload.email || '',
    province_id: resolveProvinceUuid(payload.provinceId || 'chachoengsao'),
    district: payload.district || '',
    company_name: payload.companyName || '',
    jorsorkor13: payload.jorsorkor13 || '',
    sample_apd_no: payload.sampleApdNo || '',
    crew_name: payload.crewName || '',
    headcount: payload.headcount || 6,
    transport_name: payload.transportName || '',
    cold_chain_type: payload.coldChainType || 'chilled',
  };

  if (typeof fetch === 'function') {
    try {
      const res = await fetch('/.netlify/functions/line-complete-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(reqBody),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.ok) {
          return { ok: true, via: 'netlify_function', user: data.user || null };
        }
      }
    } catch {
      // Fallback ไปบันทึกผ่าน Supabase Client โดยตรง
    }
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false, via: 'local_only' };
  try {
    const userUuid = ensureUuid(payload.userId || `line_${reqBody.line_user_id}`);
    const provUuid = resolveProvinceUuid(payload.provinceId || reqBody.province_id);
    const { data: savedUser, error: userErr } = await client
      .from('users')
      .upsert([{
        id: userUuid,
        display_name: reqBody.display_name,
        email: reqBody.email || null,
        phone: reqBody.phone || null,
        line_id: reqBody.line_user_id,
        province_id: provUuid,
        is_active: true,
        pdpa_consent_at: new Date().toISOString(),
        is_sample: false,
        updated_at: new Date().toISOString(),
      }])
      .select('id')
      .single();

    if (userErr || !savedUser?.id) {
      throw new Error(userErr?.message || 'Supabase users upsert failed');
    }

    const savedUserId = savedUser.id;
    const { data: existingRoles } = await client
      .from('user_roles')
      .select('id, role')
      .eq('user_id', savedUserId)
      .limit(1);

    if (!Array.isArray(existingRoles) || existingRoles.length === 0) {
      const { error: roleErr } = await client
        .from('user_roles')
        .insert([{ user_id: savedUserId, role: reqBody.role }]);
      if (roleErr) {
        throw new Error(roleErr.message || 'Supabase user_roles insert failed');
      }
    }

    logAdminEventToSupabase(savedUserId, 'LINE_ONBOARDING_REGISTER', 'user_roles', `role=${reqBody.role} line=${reqBody.line_user_id}`);
    return { ok: true, via: 'supabase_client', roleSaved: true, user: { id: savedUserId, role: reqBody.role } };
  } catch (err) {
    return { ok: false, via: 'local_only', error: String(err?.message || err) };
  }
}


/**
 * ตรวจสอบ LINE ID ในตาราง `public.users` (และ `public.user_roles`) บน Supabase ก่อนแสดงฟอร์มลงทะเบียน
 * หากพบว่ามีข้อมูลและบทบาทอยู่แล้ว จะคืน `{ found: true, user, role }` เพื่อข้ามไปหน้าหลักทันที
 */
export async function lookupLineUserInSupabaseClient(lineId) {
  const cleanLineId = String(lineId || '').trim();
  if (!cleanLineId) return { found: false, user: null, role: null };
  const client = getSupabaseClient();
  if (!client) return { found: false, user: null, role: null };

  try {
    const { data: users, error } = await client
      .from('users')
      .select('*')
      .eq('line_id', cleanLineId)
      .limit(1);

    if (error || !Array.isArray(users) || users.length === 0) {
      return { found: false, user: null, role: null };
    }

    const dbUser = users[0];
    let role = dbUser.role || null;
    if (!role && dbUser.id) {
      const { data: roleRows } = await client
        .from('user_roles')
        .select('role')
        .eq('user_id', dbUser.id)
        .limit(1);
      if (Array.isArray(roleRows) && roleRows.length > 0) {
        role = roleRows[0].role || null;
      }
    }

    return {
      found: Boolean(dbUser && role),
      user: dbUser,
      role,
    };
  } catch {
    return { found: false, user: null, role: null };
  }
}
