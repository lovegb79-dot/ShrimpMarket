/**
 * ShrimpMarket — Real-Time Supabase Database Service Layer
 *
 * - Primary backend: Supabase PostgreSQL + Realtime (`supabase.channel('public-changes')`)
 * - Local optimistic cache: `src/core/store.js` (so UI responds instantaneously and works seamlessly even before SQL schema is executed or in offline unit tests)
 */

import { getState, saveState, uid } from '../core/store.js';
import {
  createLotListing,
  sendRfq,
  transitionDealStatus,
  bookCrewForLot,
  recordHarvestActualWeighing,
  submitTransportQuote,
} from '../core/workflow.js';
import { getSupabaseClient } from './supabaseClient.js';

let realtimeChannel = null;
let syncStatus = 'local_fallback'; // 'connected' | 'connecting' | 'local_fallback'

export function getSupabaseSyncStatus() {
  return syncStatus;
}

/* ==================== ROW MAPPERS (Snake <-> Camel) ==================== */
function mapLotFromDb(r) {
  return {
    id: r.id,
    farmerId: r.farmer_id || 'u_farmer_01',
    farmerName: r.farmer_name,
    farmerVerified: Boolean(r.farmer_verified),
    provinceId: r.province_id,
    pondName: r.pond_name,
    listingType: r.listing_type || 'pre_harvest',
    speciesId: r.species_id || 'whiteleg',
    sizeMinPcs: Number(r.size_min_pcs || 45),
    sizeMaxPcs: Number(r.size_max_pcs || 55),
    sizeLabel: r.size_label,
    estimatedVolumeKg: Number(r.estimated_volume_kg || 0),
    reservedKg: Number(r.reserved_kg || 0),
    actualWeighedKg: r.actual_weighed_kg !== null && r.actual_weighed_kg !== undefined ? Number(r.actual_weighed_kg) : null,
    farmPricePerKg: Number(r.farm_price_per_kg || 0),
    moqKg: Number(r.moq_kg || 100),
    splittable: r.splittable !== false,
    harvestDateStart: r.harvest_date_start || '2026-12-20',
    harvestDateEnd: r.harvest_date_end || r.harvest_date_start || '2026-12-22',
    daysUntilHarvest: Number(r.days_until_harvest || 0),
    isPromo: Boolean(r.is_promo),
    promoPublishedHoursAgo: Number(r.promo_published_hours_ago ?? 24),
    status: r.status || 'Published',
    shrimpImage: r.shrimp_image || 'assets/shrimp-a1.png',
    notes: r.notes || '',
    is_sample: Boolean(r.is_sample),
  };
}

function mapLotToDb(l) {
  return {
    id: l.id,
    farmer_id: l.farmerId,
    farmer_name: l.farmerName,
    farmer_verified: Boolean(l.farmerVerified),
    province_id: l.provinceId,
    pond_name: l.pondName,
    listing_type: l.listingType,
    species_id: l.speciesId,
    size_min_pcs: l.sizeMinPcs,
    size_max_pcs: l.sizeMaxPcs,
    size_label: l.sizeLabel,
    estimated_volume_kg: l.estimatedVolumeKg,
    reserved_kg: l.reservedKg,
    actual_weighed_kg: l.actualWeighedKg,
    farm_price_per_kg: l.farmPricePerKg,
    moq_kg: l.moqKg,
    splittable: l.splittable,
    harvest_date_start: l.harvestDateStart,
    harvest_date_end: l.harvestDateEnd,
    days_until_harvest: l.daysUntilHarvest,
    is_promo: l.isPromo,
    promo_published_hours_ago: l.promoPublishedHoursAgo,
    status: l.status,
    shrimp_image: l.shrimpImage,
    notes: l.notes,
    is_sample: Boolean(l.is_sample),
  };
}

function mapDealFromDb(r) {
  return {
    id: r.id,
    lotId: r.lot_id,
    speciesId: r.species_id || 'whiteleg',
    sizeLabel: r.size_label,
    farmerId: r.farmer_id || 'u_farmer_01',
    farmerName: r.farmer_name,
    farmerPhone: r.farmer_phone || '081-456-7890',
    farmerLine: r.farmer_line || '@shrimpmarket_oa',
    buyerId: r.buyer_id || 'u_buyer_pro',
    buyerName: r.buyer_name,
    buyerTier: r.buyer_tier || 'free',
    buyerPhone: r.buyer_phone || '082-999-8877',
    originProvinceId: r.origin_province_id || 'chachoengsao',
    destinationProvinceId: r.destination_province_id || 'bangkok',
    volumeKg: Number(r.volume_kg || 0),
    quotedPricePerKg: Number(r.quoted_price_per_kg || 0),
    estimatedLandedLow: Number(r.estimated_landed_low || 0),
    estimatedLandedHigh: Number(r.estimated_landed_high || 0),
    transportMode: r.transport_mode || 'cold_truck',
    transporterName: r.transporter_name || 'รถห้องเย็นพันธมิตร',
    transportQuoteBaht: Number(r.transport_quote_baht || 0),
    status: r.status || 'RFQ_Sent',
    actualWeighedKg: r.actual_weighed_kg !== null ? Number(r.actual_weighed_kg) : null,
    actualReceivedKg: r.actual_received_kg !== null ? Number(r.actual_received_kg) : null,
    recordedTempC: r.recorded_temp_c !== null ? Number(r.recorded_temp_c) : null,
    transitHours: r.transit_hours !== null ? Number(r.transit_hours) : 2.0,
    actualLossPct: r.actual_loss_pct !== null ? Number(r.actual_loss_pct) : null,
    apdNumber: r.apd_number || '',
    reviewed: Boolean(r.reviewed),
    auditTrail: Array.isArray(r.audit_trail) ? r.audit_trail : [],
    is_sample: Boolean(r.is_sample),
  };
}

function mapDealToDb(d) {
  return {
    id: d.id,
    lot_id: d.lotId,
    species_id: d.speciesId,
    size_label: d.sizeLabel,
    farmer_id: d.farmerId,
    farmer_name: d.farmerName,
    farmer_phone: d.farmerPhone,
    farmer_line: d.farmerLine,
    buyer_id: d.buyerId,
    buyer_name: d.buyerName,
    buyer_tier: d.buyerTier,
    buyer_phone: d.buyerPhone,
    origin_province_id: d.originProvinceId,
    destination_province_id: d.destinationProvinceId,
    volume_kg: d.volumeKg,
    quoted_price_per_kg: d.quotedPricePerKg,
    estimated_landed_low: d.estimatedLandedLow,
    estimated_landed_high: d.estimatedLandedHigh,
    transport_mode: d.transportMode,
    transporter_name: d.transporterName,
    transport_quote_baht: d.transportQuoteBaht,
    status: d.status,
    actual_weighed_kg: d.actualWeighedKg,
    actual_received_kg: d.actualReceivedKg,
    recorded_temp_c: d.recordedTempC,
    transit_hours: d.transitHours,
    actual_loss_pct: d.actualLossPct,
    apd_number: d.apdNumber || '',
    reviewed: Boolean(d.reviewed),
    audit_trail: d.auditTrail || [],
    is_sample: Boolean(d.is_sample),
    updated_at: new Date().toISOString(),
  };
}

/* ==================== SUPABASE SYNC & REAL-TIME SUBSCRIPTION ==================== */

export async function syncFromSupabase() {
  const client = getSupabaseClient();
  if (!client) {
    syncStatus = 'local_fallback';
    return { ok: false, mode: 'local_fallback' };
  }
  try {
    const [lotsRes, dealsRes, bookingsRes] = await Promise.all([
      client.from('shrimp_lots').select('*').order('created_at', { ascending: false }),
      client.from('rfqs_and_deals').select('*').order('created_at', { ascending: false }),
      client.from('workforce_bookings').select('*').order('created_at', { ascending: false }),
    ]);

    if (lotsRes.error && dealsRes.error) {
      syncStatus = 'local_fallback';
      return { ok: false, mode: 'local_fallback', error: lotsRes.error.message };
    }

    const state = getState();
    let updated = false;

    if (!lotsRes.error && Array.isArray(lotsRes.data) && lotsRes.data.length > 0) {
      state.lots = lotsRes.data.map(mapLotFromDb);
      updated = true;
    }
    if (!dealsRes.error && Array.isArray(dealsRes.data) && dealsRes.data.length > 0) {
      state.deals = dealsRes.data.map(mapDealFromDb);
      updated = true;
    }
    if (!bookingsRes.error && Array.isArray(bookingsRes.data) && bookingsRes.data.length > 0) {
      state.crewBookings = bookingsRes.data.map((b) => ({
        id: b.id,
        crewId: b.crew_id,
        crewName: b.crew_name,
        lotId: b.lot_id,
        farmerId: b.farmer_id,
        farmerName: b.farmer_name,
        harvestDate: b.harvest_date,
        estimatedVolumeKg: Number(b.estimated_volume_kg || 0),
        rateAmount: Number(b.rate_amount || 0),
        status: b.status || 'Pending',
        bookedAt: b.booked_at,
        deadlineAt: b.deadline_at,
        actualWeighing: b.actual_weighing || null,
        is_sample: Boolean(b.is_sample),
      }));
      updated = true;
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
 * Subscribe to Supabase Real-time changes across `shrimp_lots`, `rfqs_and_deals`,
 * `workforce_bookings`, and `transport_quotes` via `supabase.channel('public-changes')`.
 */
export function subscribeToRealtimeChanges(onChange) {
  const client = getSupabaseClient();
  if (!client) return null;

  if (realtimeChannel) {
    try { client.removeChannel(realtimeChannel); } catch {}
    realtimeChannel = null;
  }

  syncStatus = 'connecting';
  realtimeChannel = client
    .channel('public-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shrimp_lots' }, async (payload) => {
      await syncFromSupabase();
      if (typeof onChange === 'function') onChange('shrimp_lots', payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rfqs_and_deals' }, async (payload) => {
      await syncFromSupabase();
      if (typeof onChange === 'function') onChange('rfqs_and_deals', payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'workforce_bookings' }, async (payload) => {
      await syncFromSupabase();
      if (typeof onChange === 'function') onChange('workforce_bookings', payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'transport_quotes' }, async (payload) => {
      await syncFromSupabase();
      if (typeof onChange === 'function') onChange('transport_quotes', payload);
    })
    .subscribe((status) => {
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
      client.from('shrimp_lots').upsert([mapLotToDb(res.lot)]).then(() => {}).catch(() => {});
    }
  }
  return res;
}

export function createRFQ(buyerUser, payload) {
  const res = sendRfq(buyerUser, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      client.from('rfqs_and_deals').upsert([mapDealToDb(res.deal)]).then(() => {}).catch(() => {});
    }
  }
  return res;
}

export function updateDealStatus(actorUser, dealId, nextStatus, details = {}) {
  const res = transitionDealStatus(actorUser, dealId, nextStatus, details);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      client.from('rfqs_and_deals').upsert([mapDealToDb(res.deal)]).then(() => {}).catch(() => {});
      const lot = getState().lots.find((l) => l.id === res.deal.lotId);
      if (lot) {
        client.from('shrimp_lots').update({ reserved_kg: lot.reservedKg }).eq('id', lot.id).then(() => {}).catch(() => {});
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
      client.from('workforce_bookings').upsert([{
        id: b.id,
        crew_id: b.crewId,
        crew_name: b.crewName,
        lot_id: b.lotId,
        farmer_id: b.farmerId,
        farmer_name: b.farmerName,
        harvest_date: b.harvestDate,
        estimated_volume_kg: b.estimatedVolumeKg,
        rate_amount: b.rateAmount,
        status: b.status,
        booked_at: b.bookedAt,
        deadline_at: b.deadlineAt,
        actual_weighing: b.actualWeighing,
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
      client.from('workforce_bookings').update({
        status: res.booking.status,
        actual_weighing: res.booking.actualWeighing,
      }).eq('id', bookingId).then(() => {}).catch(() => {});
    }
  }
  return res;
}

export function saveTransportQuote(providerUser, dealId, payload) {
  const res = submitTransportQuote(providerUser, dealId, payload);
  if (res.ok) {
    const client = getSupabaseClient();
    if (client) {
      client.from('transport_quotes').insert([{
        id: uid('tq'),
        deal_id: dealId,
        provider_id: providerUser?.id || 'u_transport_01',
        provider_name: res.deal.transporterName,
        quote_baht: res.deal.transportQuoteBaht,
        recorded_temp_c: res.deal.recordedTempC,
        transit_status: res.deal.status,
        is_sample: false,
      }]).then(() => {}).catch(() => {});
      client.from('rfqs_and_deals').upsert([mapDealToDb(res.deal)]).then(() => {}).catch(() => {});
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
