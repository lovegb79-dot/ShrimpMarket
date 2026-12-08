/**
 * ShrimpMarket — ชุดทดสอบอัตโนมัติครบวงจร (Public Marketplace, Auth, Security,
 * Landed Cost Chilled/Frozen, Deal Flow, Farm Profile, Worker Application, MOC Prices,
 * Zero-Emoji & 100% data-action Coverage)
 *
 * Owner: Agent 5 (@qa-tester) — รันด้วย:
 *   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m /Users/dechawichhoomarj/Desktop/ShrimpMarket001/tests/brd_full_suite.mjs
 */

import { resetState, getState } from '../src/core/store.js';
import {
  validatePassword,
  validateUserPassword,
  registerAccount,
  loginWithCredentials,
  quickDemoLogin,
  getCurrentSessionUser,
  logout,
} from '../src/core/auth.js';
import { calculateLandedCost, COLD_CHAIN_TYPES, evaluateFreshness } from '../src/core/landedCost.js';
import {
  sendRfq,
  transitionDealStatus,
  submitDealThreePartReview,
  approveFarmVerification,
  setBuyerProTier,
  updateSystemSettings,
  computeKpiDashboard,
  updateFarmProfile,
  submitWorkerApplication,
  searchCrews,
  requestBuyerProUpgrade,
} from '../src/core/workflow.js';
import { ROLE_MENUS, renderPortalContent } from '../src/ui/views_portal.js';
import { renderLandingPage, renderMocPricesSection } from '../src/ui/views_landing.js';
import { buildAssistantReply, renderChatbotWidget } from '../src/ui/chatbot.js';
import {
  getLots,
  createLot,
  createRFQ,
  updateDealStatus,
  payBuyerProInDb,
  getCrewsInDb,
  updateFarmProfileInDb,
  submitWorkerApplicationInDb,
} from '../src/services/db.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    print(`PASS: ${name}`);
  } catch (err) {
    failed++;
    print(`FAIL: ${name} -> ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function readLocalFile(relPath) {
  if (typeof readFile === 'function') {
    return readFile(relPath);
  }
  throw new Error(`readFile not available for ${relPath}`);
}

resetState();
logout();

test('1. Public Storefront (14+ Sample Lots w/ Trust Info & Photos, MOC Prices mex.moc.go.th, Worker Apply CTA, No Online Card Payment, Chatbot)', () => {
  assert(getCurrentSessionUser() === null, 'Must start logged out');
  const state = getState();
  assert(state.lots.length >= 14, `Must have >= 14 sample lots (found ${state.lots.length})`);
  assert(state.lots.every((l) => l.shrimpImage && l.shrimpImage.startsWith('assets/')), 'Every sample lot must have a real image path');

  const html = renderLandingPage(state, {
    heroSlideIdx: 0,
    publicFilters: { speciesId: 'all', provinceId: 'all', sizeBand: 'all', listingType: 'all', coldChainType: 'all', verifiedOnly: false, search: '' },
  });
  assert(html.includes('hero-motion-wrap'), 'Ken Burns Hero Motion Slider present');
  assert(html.includes('ecom-filter-sidebar') && html.includes('ecom-product-grid'), 'Storefront sidebar + product grid present');
  assert(html.includes('3 จังหวัดนำร่อง') && html.includes('ฉะเชิงเทรา') && html.includes('ชลบุรี') && html.includes('สมุทรสาคร'), '3 Pilot Provinces shown');
  assert(html.includes('ราคาขาย') && html.includes('สั่งซื้อเลย') && html.includes('ขอใบเสนอราคา'), 'Selling price & split Order/RFQ buttons present');
  assert(html.includes('mocAreaGrad_0') && html.includes('mocChartTooltip') && html.includes('รายเดือน (12 เดือนล่าสุด)'), 'Smooth gradient MOC price chart with monthly default & interactive tooltip present');
  assert(!html.includes('landedCostForm'), 'Landed Cost Calculator must be HIDDEN before login');
  assert(!html.includes('portal-sidebar'), 'Internal sidebar must be HIDDEN before login');
  assert(html.includes('Admin Portal') && html.includes('#/admin-login'), 'Hidden Admin Portal footer link present');

  // Farm trust metrics & cold-chain type shown on landing cards
  assert(html.includes('ปิดแล้ว') && html.includes('ดีล'), 'Farm trust badge (completed deals) shown on cards');
  assert(html.includes('กก./เดือน'), 'Farm monthly capacity shown on cards');
  assert(html.includes('แช่เย็น') && html.includes('แช่แข็ง'), 'Chilled & Frozen cold-chain badges shown');

  // MOC reference prices table & chart (mex.moc.go.th — ค้าปลีกและค้าส่ง) per Brief #121
  assert(html.includes('mex.moc.go.th'), 'Public landing must reference mex.moc.go.th MOC prices');
  assert(html.includes('ค้าปลีก') && html.includes('ค้าส่ง'), 'MOC prices section shows both ค้าปลีก and ค้าส่ง');
  assert(html.includes('<svg'), 'MOC prices section renders vector SVG chart/icons');

  // Worker application button on storefront
  assert(html.includes('data-action="open-worker-apply"'), 'Public page includes สมัครงานทีมจับ-คัด-แพ็ก button');

  // No online card checkout / credit card input on public page
  assert(!/หมายเลขบัตร|CVV|credit-card-form|card_number/i.test(html), 'Public page must NOT contain online credit card checkout form');

  // Internal BRD jargon still forbidden on public page (updated per #121/#127)
  for (const forbiddenTerm of ['B2B', 'BR-12', 'KPI', '100,000', 'จสค. 13 หลัก', 'APD']) {
    assert(!html.includes(forbiddenTerm), `Public page must NOT contain forbidden internal term: ${forbiddenTerm}`);
  }

  // Chatbot replies for prices, MOC, chilled/frozen, worker apply & no online card payment
  const chatHtml = renderChatbotWidget({ open: true, messages: [] });
  assert(chatHtml.includes('chatbot-panel'), 'Compact AI Assistant widget renders');
  assert(buildAssistantReply('ราคาขายกุ้งขาว').includes('ราคาขาย'), 'Chatbot answers shrimp prices');
  assert(buildAssistantReply('ราคากลางกระทรวงพาณิชย์ mex.moc.go.th').includes('mex.moc.go.th'), 'Chatbot answers MOC prices');
  assert(buildAssistantReply('ขนส่งแช่เย็นกับแช่แข็งต่างกันยังไง').includes('-18'), 'Chatbot explains chilled vs frozen');
  assert(buildAssistantReply('สมัครงานทีมจับกุ้ง').includes('จับ'), 'Chatbot explains worker application');
  assert(buildAssistantReply('จ่ายบัตรเครดิตออนไลน์ได้ไหม').includes('ไม่มี'), 'Chatbot clarifies no online card payment');
});

test('1b. Database Service Layer (src/services/db.js) & Admin/Super Admin Email+Password Login', () => {
  const lots = getLots();
  assert(lots.length >= 14, 'db.getLots() must return >= 14 published lots');
  const farmer = quickDemoLogin('u_farmer_01').user;
  const created = createLot(farmer, {
    speciesId: 'whiteleg',
    pondName: 'บ่อ DB Test',
    estimatedVolumeKg: 500,
    farmPricePerKg: 155,
    moqKg: 100,
    coldChainType: 'frozen',
  });
  assert(created.ok && created.lot.coldChainType === 'frozen', 'db.createLot() must work and persist coldChainType');
  const pro = quickDemoLogin('u_buyer_pro').user;
  const rfq = createRFQ(pro, { lotId: created.lot.id, volumeKg: 200, coldChainType: 'frozen' });
  assert(rfq.ok && rfq.deal.coldChainType === 'frozen', 'db.createRFQ() must work and propagate coldChainType');
  const upd = updateDealStatus(farmer, rfq.deal.id, 'Quoted');
  assert(upd.ok && upd.deal.status === 'Quoted', 'db.updateDealStatus() must work');
  logout();

  const adminQuick = quickDemoLogin('u_admin_01');
  assert(adminQuick.ok && adminQuick.user.role === 'admin', 'Admin quick test login (u_admin_01) must succeed for testing');
  logout();
  assert(quickDemoLogin('u_super_admin').ok === false, 'Super Admin quick demo login MUST remain blocked');

  const adminLogin = loginWithCredentials({ email: 'admin@shrimpmarket.th', password: 'Admin@2026', adminOnly: true });
  assert(adminLogin.ok && adminLogin.user.role === 'admin', 'Admin must log in via admin@shrimpmarket.th / Admin@2026');
  logout();

  const superLogin = loginWithCredentials({ email: 'super@shrimpmarket.th', password: 'Super.2026', adminOnly: true });
  assert(superLogin.ok && superLogin.user.role === 'super_admin', 'Super Admin must log in via super@shrimpmarket.th / Super.2026');
  logout();
});

test('2. Normal User (>=6 chars) vs Admin Strict Password Policy (8-10 chars) & 3-Strike 5-Min Admin Lockout', () => {
  assert(validateUserPassword('12345').valid === false, 'Normal user <6 chars must fail');
  assert(validateUserPassword('farm12').valid === true, 'Normal user 6 chars must pass');

  assert(validatePassword('Ab1.def').valid === false, 'Admin 7 chars must fail');
  assert(validatePassword('Ab1.defghij').valid === false, 'Admin 11 chars must fail');
  assert(validatePassword('Abcdef12').valid === false, 'Admin missing special char must fail');
  assert(validatePassword('Admin@2026').valid === true, 'Admin@2026 must pass');
  assert(validatePassword('Super.2026').valid === true, 'Super.2026 must pass');

  const reg = registerAccount({ contact: '081-234-5678', name: 'ฟาร์มทดสอบใหม่', provinceId: 'chachoengsao', role: 'farmer', password: 'farm123' });
  assert(reg.ok === true && reg.user.role === 'farmer', 'Normal user 6+ char registration must succeed');
  logout();

  const t0 = 1700000000000;
  assert(loginWithCredentials({ email: 'admin@shrimpmarket.th', password: 'Wrong@11', adminOnly: true, now: t0 }).ok === false, 'Admin Strike 1');
  assert(loginWithCredentials({ email: 'admin@shrimpmarket.th', password: 'Wrong@22', adminOnly: true, now: t0 + 1000 }).ok === false, 'Admin Strike 2');
  const strike3 = loginWithCredentials({ email: 'admin@shrimpmarket.th', password: 'Wrong@33', adminOnly: true, now: t0 + 2000 });
  assert(strike3.ok === false && strike3.code === 'ACCOUNT_LOCKED', 'Admin Strike 3 must lock account for 5 minutes');
  const blockedCorrect = loginWithCredentials({ email: 'admin@shrimpmarket.th', password: 'Admin@2026', adminOnly: true, now: t0 + 60000 });
  assert(blockedCorrect.ok === false && blockedCorrect.code === 'ACCOUNT_LOCKED', 'Even correct Admin password blocked during 5-min lockout');
  assert(getState().adminLogs.some((l) => l.action === 'ADMIN_ACCOUNT_LOCKED'), 'admin_logs must record Admin lockout');
  const unlocked = loginWithCredentials({ email: 'admin@shrimpmarket.th', password: 'Admin@2026', adminOnly: true, now: t0 + 5 * 60 * 1000 + 3000 });
  assert(unlocked.ok === true, 'Admin must unlock automatically after 5 minutes');
  logout();
});

test('3. Strict Role-Based Menus Isolation (4 Front-Office Quick Login Roles + Farm Profile & Buyer MOC Tabs)', () => {
  assert(ROLE_MENUS.farmer.every((m) => !['marketplace', 'kpi_dashboard', 'quote_requests'].includes(m.id)), 'Farmer sees ONLY farmer menus');
  assert(ROLE_MENUS.farmer.some((m) => m.id === 'farm_profile'), 'Farmer has farm_profile tab');
  assert(ROLE_MENUS.buyer.every((m) => !['pre_harvest', 'apd_verify', 'kpi_dashboard', 'farm_profile'].includes(m.id)), 'Buyer sees ONLY buyer menus');
  assert(ROLE_MENUS.buyer.some((m) => m.id === 'moc_prices'), 'Buyer has moc_prices tab');
  assert(ROLE_MENUS.crew_leader.every((m) => !['marketplace', 'kpi_dashboard'].includes(m.id)), 'Crew sees ONLY crew menus');
  assert(ROLE_MENUS.transport_provider.every((m) => !['marketplace', 'kpi_dashboard'].includes(m.id)), 'Transport sees ONLY transport menus');
  assert(ROLE_MENUS.admin.some((m) => m.id === 'kpi_dashboard' && m.label.includes('KPI')), 'Admin sees Admin KPI menu');

  for (const id of ['u_farmer_01', 'u_buyer_pro', 'u_crew_01', 'u_transport_01']) {
    const r = quickDemoLogin(id);
    assert(r.ok && getCurrentSessionUser().id === id, `Quick demo login ${id} must work`);
  }
  logout();
});

test('4. Landed Cost Calculator: Chilled (2-8°C, >6h warning) vs Frozen (-18°C, no 6h warning, frozen rates) & hasOwnWorkers = 0', () => {
  const s = getState();
  assert(COLD_CHAIN_TYPES && COLD_CHAIN_TYPES.chilled && COLD_CHAIN_TYPES.frozen, 'COLD_CHAIN_TYPES exports chilled and frozen');

  // Chilled short route (BRD exact range)
  const chilledShort = calculateLandedCost({
    weightKg: 1000,
    farmPricePerKg: 150,
    originProvinceId: 'chachoengsao',
    destinationProvinceId: 'bangkok',
    catchingMode: 'pond_lump',
    iceMode: 'range_brd',
    boxSizeKg: 30,
    transportMode: 'cold_truck',
    coldChainType: 'chilled',
    tempC: 3.5,
  }, s);
  assert(chilledShort.coldChainType === 'chilled', 'coldChainType === chilled');
  assert(chilledShort.isRange === true && chilledShort.landedCostLow > 165 && chilledShort.landedCostHigh < 190, 'Must show BRD range');
  assert(chilledShort.freshness.isAlert === false, 'Chilled 2-8C & <6h safe');

  // Chilled > 8C triggers danger alert
  const chilledHot = calculateLandedCost({
    weightKg: 500,
    farmPricePerKg: 150,
    originProvinceId: 'chachoengsao',
    destinationProvinceId: 'bangkok',
    coldChainType: 'chilled',
    tempC: 10,
  }, s);
  assert(chilledHot.freshness.isAlert === true && chilledHot.freshness.level === 'danger', 'Chilled Temp > 8C triggers danger alert');

  // Chilled long route (>6h, e.g. Chachoengsao -> Chiang Mai) triggers >6h freshness warning
  const chilledLong = calculateLandedCost({
    weightKg: 500,
    farmPricePerKg: 150,
    originProvinceId: 'chachoengsao',
    destinationProvinceId: 'chiang_mai',
    coldChainType: 'chilled',
    tempC: 3.5,
  }, s);
  assert(chilledLong.transitHours > 6, `Chachoengsao->Chiang Mai should exceed 6h (got ${chilledLong.transitHours})`);
  assert(chilledLong.freshness.isAlert === true, 'Chilled >6h transit MUST trigger freshness alert');

  // Frozen long route (-18C, >6h): NO 6h warning, uses frozen cold-chain rates
  const frozenLong = calculateLandedCost({
    weightKg: 500,
    farmPricePerKg: 150,
    originProvinceId: 'chachoengsao',
    destinationProvinceId: 'chiang_mai',
    coldChainType: 'frozen',
    tempC: -18,
  }, s);
  assert(frozenLong.coldChainType === 'frozen', 'coldChainType === frozen');
  assert(frozenLong.freshness.isAlert === false, 'Frozen -18C on >6h long route must NOT trigger 6h freshness alert');
  const chilledTransport = chilledLong.breakdown.find((b) => b.key === 'transport');
  const frozenTransport = frozenLong.breakdown.find((b) => b.key === 'transport');
  const chilledIce = chilledLong.breakdown.find((b) => b.key === 'ice');
  const frozenIce = frozenLong.breakdown.find((b) => b.key === 'ice');
  assert(frozenTransport.low > chilledTransport.low, `Frozen transport (${frozenTransport.low}) must exceed chilled (${chilledTransport.low})`);
  assert(frozenIce.low > chilledIce.low, `Frozen cooling/gel (${frozenIce.low}) must exceed chilled ice (${chilledIce.low})`);

  // Frozen above -18C (e.g. -10C) triggers danger alert
  const frozenWarm = evaluateFreshness({ transitHours: 10, tempC: -10, settings: s.settings, coldChainType: 'frozen' });
  assert(frozenWarm.isAlert === true && frozenWarm.level === 'danger', 'Frozen above -18C must trigger danger alert');

  // hasOwnWorkers === true => catching, sorting, packing all === 0 immediately
  const ownWorkers = calculateLandedCost({
    weightKg: 500,
    farmPricePerKg: 150,
    originProvinceId: 'chachoengsao',
    destinationProvinceId: 'bangkok',
    hasOwnWorkers: true,
    coldChainType: 'chilled',
  }, s);
  for (const key of ['catching', 'sorting', 'packing']) {
    const row = ownWorkers.breakdown.find((b) => b.key === key);
    assert(row && row.low === 0 && row.high === 0, `hasOwnWorkers=true must force ${key} cost === 0`);
  }
});

test('5. End-to-End 10-Status Deal, Mandatory APD, 3-Part Review, completedDealsCount & Admin Real vs Sample KPI', () => {
  resetState();
  const pro = quickDemoLogin('u_buyer_pro').user;
  const beforeRes = getState().lots.find((l) => l.id === 'lot_001').reservedKg;
  const beforeCompleted = getState().users.find((u) => u.id === 'u_farmer_01').completedDealsCount || 0;
  const rfq = sendRfq(pro, { lotId: 'lot_001', volumeKg: 300 });
  assert(rfq.ok, 'Pro RFQ succeeds');
  assert(getState().lots.find((l) => l.id === 'lot_001').reservedKg === beforeRes + 300, 'Reserved stock deducted immediately on order');
  assert(getState().notifications.some((n) => n.role === 'farmer' && n.dealId === rfq.deal.id && n.read === false), 'Farmer receives real-time unread order notification');

  const farmer = quickDemoLogin('u_farmer_01').user;
  assert(transitionDealStatus(farmer, rfq.deal.id, 'Quoted').ok, 'Quoted ok');
  assert(transitionDealStatus(farmer, rfq.deal.id, 'Confirmed').ok, 'Confirmed ok');
  assert(getState().lots.find((l) => l.id === 'lot_001').reservedKg === beforeRes + 300, 'No double deduction on Confirmed');
  assert(getState().notifications.some((n) => n.role === 'buyer' && n.targetUserId === pro.id && n.dealId === rfq.deal.id && n.title.includes('ยืนยันรับออเดอร์')), 'Buyer receives real-time notification when Farmer confirms order');
  transitionDealStatus(farmer, rfq.deal.id, 'Harvest_In_Progress', { actualWeighedKg: 300 });
  transitionDealStatus(farmer, rfq.deal.id, 'Packing_Ready');
  const tr = quickDemoLogin('u_transport_01').user;
  transitionDealStatus(tr, rfq.deal.id, 'In_Transit', { recordedTempC: 3.1 });
  transitionDealStatus(tr, rfq.deal.id, 'Delivered', { recordedTempC: 3.3 });

  const bPro = quickDemoLogin('u_buyer_pro').user;
  assert(transitionDealStatus(bPro, rfq.deal.id, 'Completed', { actualReceivedKg: 294, apdNumber: '' }).ok === false, 'Marine shrimp requires APD');
  assert(transitionDealStatus(bPro, rfq.deal.id, 'Completed', { actualReceivedKg: 294, apdNumber: 'APD-69-123456' }).ok === true, 'Completed with APD ok');
  assert((getState().users.find((u) => u.id === 'u_farmer_01').completedDealsCount || 0) === beforeCompleted + 1, 'Farmer completedDealsCount increments on Completed');
  assert(submitDealThreePartReview(bPro, rfq.deal.id, { farmScore: 5, crewScore: 5, transportScore: 5 }).ok === true, '3-part review ok');

  const admin = loginWithCredentials({ email: 'admin@shrimpmarket.th', password: 'Admin@2026', adminOnly: true }).user;
  assert(approveFarmVerification(admin, 'u_farmer_02').ok, 'Admin verify farm ok');
  assert(setBuyerProTier(admin, 'u_buyer_free', 'pro').ok, 'Admin activate Pro ok');
  assert(updateSystemSettings(admin, { proMonthlyPrice: 490, partnerTransportFeePerDeal: 150 }).ok, 'Admin update settings ok');

  const kpi = computeKpiDashboard(getState());
  assert(kpi.real.completedDeals === 1 && kpi.real.transportRevenue === 150 && kpi.real.proRevenue === 290, 'Real KPI separated from is_sample');
  logout();
});

test('6. Off-Platform Pro Upgrade UI (NO Online Card/Payment Form — LINE OA / Phone Only) & Backend Pro Tier Support', () => {
  resetState();
  const freeBuyer = quickDemoLogin('u_buyer_free').user;
  assert(freeBuyer.tier === 'free', 'Starts as Buyer Free');

  // Verify pro_upgrade portal view has NO online card/checkout payment form (per #121/#127)
  const proHtml = renderPortalContent(getState(), freeBuyer, 'pro_upgrade', {});
  assert(proHtml.includes('data-action="request-pro"'), 'pro_upgrade view provides off-platform request-pro action');
  assert(proHtml.includes('data-action="contact-admin-line"'), 'pro_upgrade view provides LINE OA admin contact action');
  assert(!proHtml.includes('proPaymentCheckoutForm'), 'pro_upgrade UI must NOT render online payment checkout form');
  assert(!/หมายเลขบัตร|เลขบัตรเครดิต|CVV/i.test(proHtml), 'pro_upgrade UI must NOT ask for credit card details');

  // Off-platform Pro upgrade request works cleanly
  const reqRes = requestBuyerProUpgrade(freeBuyer);
  assert(reqRes.ok === true, 'Off-platform requestBuyerProUpgrade succeeds');

  // Backend payBuyerProInDb remains functional for admin/offline reconciliation
  const payRes = payBuyerProInDb(freeBuyer, { paymentMethod: 'bank_transfer', referenceNo: 'OFFLINE-2026-0001' });
  assert(payRes.ok && payRes.user.tier === 'pro', 'Pro activation recorded');
  assert(payRes.receipt.amount === 290 && payRes.receipt.status === 'verified', 'First month promo 290 THB recorded');
  logout();
});

test('7. All 14 Sample Lots & Farms Completeness (district, province, monthlyCapacityKg, completedDealsCount, ratingAvg, coldChainType) & Schema SQL', () => {
  resetState();
  const state = getState();
  assert(state.lots.length >= 14, `Expected >= 14 lots, found ${state.lots.length}`);

  let chilledCount = 0;
  let frozenCount = 0;
  for (const lot of state.lots) {
    assert(typeof lot.district === 'string' && lot.district.trim().length > 0, `Lot ${lot.id} missing district`);
    assert(typeof lot.province === 'string' && lot.province.trim().length > 0, `Lot ${lot.id} missing province`);
    assert(typeof lot.monthlyCapacityKg === 'number' && lot.monthlyCapacityKg > 0, `Lot ${lot.id} missing monthlyCapacityKg > 0`);
    assert(typeof lot.completedDealsCount === 'number' && lot.completedDealsCount >= 0, `Lot ${lot.id} missing completedDealsCount`);
    assert(typeof lot.ratingAvg === 'number' && lot.ratingAvg >= 1 && lot.ratingAvg <= 5, `Lot ${lot.id} invalid ratingAvg: ${lot.ratingAvg}`);
    assert(lot.coldChainType === 'chilled' || lot.coldChainType === 'frozen', `Lot ${lot.id} invalid coldChainType: ${lot.coldChainType}`);
    if (lot.coldChainType === 'chilled') chilledCount++;
    if (lot.coldChainType === 'frozen') frozenCount++;
  }
  assert(chilledCount > 0 && frozenCount > 0, 'Sample lots must include both chilled and frozen coldChainType');

  // Verify Supabase SQL schema defines all 5 new columns
  const sql = readLocalFile('docs/supabase_schema.sql');
  for (const col of ['district', 'province', 'monthly_capacity_kg', 'completed_deals_count', 'cold_chain_type']) {
    assert(sql.includes(col), `docs/supabase_schema.sql missing column: ${col}`);
  }
});

test('8. Farm Profile Update (updateFarmProfileInDb / updateFarmProfile) Syncs Immediately to All Farm Lots & Enforces Role Guard', () => {
  resetState();
  const buyer = quickDemoLogin('u_buyer_pro').user;
  const blocked = updateFarmProfileInDb(buyer, { name: 'Hacked Farm' });
  assert(blocked.ok === false, 'Buyer must NOT be allowed to update farm profile');
  logout();

  const farmer = quickDemoLogin('u_farmer_01').user;
  const upd = updateFarmProfileInDb(farmer, {
    name: 'ฟาร์มบางปะกง พรีเมียม อัปเดต',
    district: 'อ.บ้านโพธิ์',
    provinceId: 'chachoengsao',
    monthlyCapacityKg: 18500,
    coldChainType: 'frozen',
    phone: '089-888-7777',
    lineId: '@bangpakong_new',
  });
  assert(upd.ok === true, `updateFarmProfileInDb must succeed: ${upd.error || ''}`);
  assert(upd.user.district === 'อ.บ้านโพธิ์', 'User district updated');
  assert(upd.user.monthlyCapacityKg === 18500, 'User monthlyCapacityKg updated');
  assert(upd.user.coldChainType === 'frozen', 'User coldChainType updated');

  // Verify all lots owned by u_farmer_01 are synced immediately
  const farmerLots = getState().lots.filter((l) => l.farmerId === 'u_farmer_01');
  assert(farmerLots.length > 0, 'Farmer owns at least 1 lot');
  for (const lot of farmerLots) {
    assert(lot.farmerName === 'ฟาร์มบางปะกง พรีเมียม อัปเดต', `Lot ${lot.id} farmerName synced`);
    assert(lot.district === 'อ.บ้านโพธิ์', `Lot ${lot.id} district synced`);
    assert(lot.monthlyCapacityKg === 18500, `Lot ${lot.id} monthlyCapacityKg synced`);
  }

  // Direct workflow updateFarmProfile also works cleanly
  const wfUpd = updateFarmProfile(getCurrentSessionUser(), { monthlyCapacityKg: 20000 });
  assert(wfUpd.ok && wfUpd.user.monthlyCapacityKg === 20000, 'workflow.updateFarmProfile works');
  logout();
});

test('9. Worker Application (submitWorkerApplicationInDb) & Crew Search (getCrewsInDb / searchCrews by Task, Province & District)', () => {
  resetState();
  const beforeCount = getState().crews.length;

  const appRes = submitWorkerApplicationInDb({
    teamName: 'ทีมจับคัดแพ็ก แหลมฉบัง โปร',
    leaderName: 'นายสมชาย แข็งแรง',
    phone: '088-555-4433',
    lineId: '@laemchabang_crew',
    skills: ['จับกุ้ง', 'คัดไซซ์', 'แพ็กสินค้า'],
    provinceId: 'chonburi',
    district: 'อ.ศรีราชา',
    headcount: 8,
    rateType: 'per_kg',
    rateAmount: 4,
    rateLabel: '4 บาท/กก.',
    equipment: 'อวนลาก ถังน้ำแข็ง ตาชั่งดิจิทัล',
  });
  assert(appRes.ok === true && appRes.crew, `submitWorkerApplicationInDb must succeed: ${appRes.error || ''}`);
  assert(getState().crews.length === beforeCount + 1, 'New crew persisted in state.crews immediately');

  // Filter by task + province + district via getCrewsInDb
  const byFull = getCrewsInDb({ task: 'catching', provinceId: 'chonburi', district: 'ศรีราชา' });
  assert(byFull.some((c) => c.id === appRes.crew.id), 'getCrewsInDb finds newly registered crew by task+province+district');

  // Filter via workflow.searchCrews using Thai task names (จับกุ้ง, คัดไซซ์, แพ็กสินค้า)
  for (const taskName of ['จับกุ้ง', 'คัดไซซ์', 'แพ็กสินค้า', 'catching', 'sorting', 'packing']) {
    const found = searchCrews(getState(), { task: taskName, provinceId: 'chonburi', district: 'ศรีราชา' });
    assert(found.some((c) => c.id === appRes.crew.id), `searchCrews must match task "${taskName}"`);
  }

  // Non-matching province returns empty for that district
  const wrongProv = searchCrews(getState(), { task: 'packing', provinceId: 'chiang_mai', district: 'ศรีราชา' });
  assert(!wrongProv.some((c) => c.id === appRes.crew.id), 'Wrong province must not match Chonburi crew');

  // Direct workflow.submitWorkerApplication validation rejects missing required fields
  const badApp = submitWorkerApplication({ teamName: '' });
  assert(badApp.ok === false, 'Empty worker application must be rejected');
});

test('10. Static & Runtime UI Audit: 100% data-action Handler Coverage, 100% Form Coverage, EMOJI_COUNT === 0 & MOC Chart', () => {
  const uiFiles = [
    'src/ui/app.js',
    'src/ui/chatbot.js',
    'src/ui/icons.js',
    'src/ui/views_calculator.js',
    'src/ui/views_landing.js',
    'src/ui/views_portal.js',
  ];

  // 1) EMOJI_COUNT === 0 across all UI files + index.html (Vector SVG Icons ONLY)
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/u;
  const emojiHits = [];
  for (const file of [...uiFiles, 'index.html']) {
    const src = readLocalFile(file);
    if (emojiRegex.test(src)) {
      emojiHits.push(file);
    }
  }
  assert(emojiHits.length === 0, `EMOJI_COUNT must be 0 — emoji found in: ${emojiHits.join(', ')}`);

  // 2) Every data-action="..." emitted in src/ui/*.js MUST have a handler in src/ui/app.js
  const allActions = new Set();
  const actionAttrRegex = /data-action="([^"]+)"/g;
  for (const file of uiFiles) {
    const src = readLocalFile(file);
    let m;
    while ((m = actionAttrRegex.exec(src)) !== null) {
      allActions.add(m[1]);
    }
  }
  assert(allActions.size >= 25, `Expected >= 25 interactive data-action buttons, found ${allActions.size}`);

  const appSrc = readLocalFile('src/ui/app.js');
  const handledActions = new Set();
  const handlerRegex = /(?:action\s*===\s*|case\s+)['"]([^'"]+)['"]/g;
  let hm;
  while ((hm = handlerRegex.exec(appSrc)) !== null) {
    handledActions.add(hm[1]);
  }

  const unhandled = [...allActions].filter((a) => !handledActions.has(a));
  assert(unhandled.length === 0, `Unhandled data-action(s) in src/ui/app.js: ${unhandled.join(', ')}`);

  // 3) Every <form id="..."> emitted in src/ui/*.js MUST have a submit handler in src/ui/app.js
  const allForms = new Set();
  const formIdRegex = /<form[^>]*\sid="([^"]+)"/g;
  for (const file of uiFiles) {
    const src = readLocalFile(file);
    let fm;
    while ((fm = formIdRegex.exec(src)) !== null) {
      allForms.add(fm[1]);
    }
  }
  const unhandledForms = [...allForms].filter(
    (fid) => !appSrc.includes(`'${fid}'`) && !appSrc.includes(`"${fid}"`) && !appSrc.includes(`'#${fid}'`) && !appSrc.includes(`"#${fid}"`)
  );
  assert(unhandledForms.length === 0, `Unhandled form id(s) in src/ui/app.js: ${unhandledForms.join(', ')}`);

  // 4) MOC prices section renders cleanly (mex.moc.go.th, ค้าปลีก, ค้าส่ง, SVG chart)
  const mocHtml = renderMocPricesSection();
  assert(mocHtml.includes('mex.moc.go.th') && mocHtml.includes('<svg') && mocHtml.includes('ค้าปลีก') && mocHtml.includes('ค้าส่ง'), 'renderMocPricesSection renders MOC table & SVG chart');

  // 5) Farmer portal views render farm_profile, coldChainType selector & crew task/district filters
  resetState();
  const farmer = quickDemoLogin('u_farmer_01').user;
  const profileHtml = renderPortalContent(getState(), farmer, 'farm_profile', {});
  assert(profileHtml.includes('id="farmerProfileForm"'), 'Farmer farm_profile renders #farmerProfileForm');
  const createLotHtml = renderPortalContent(getState(), farmer, 'pre_harvest', {});
  assert(createLotHtml.includes('id="lotColdChainType"') && createLotHtml.includes('frozen') && createLotHtml.includes('chilled'), 'Farmer create lot form supports chilled & frozen');
  const crewHtml = renderPortalContent(getState(), farmer, 'workforce', { crewFilter: {} });
  assert(crewHtml.includes('id="crewFilterTask"') && crewHtml.includes('id="crewFilterProvince"') && crewHtml.includes('id="crewFilterDistrict"'), 'Farmer crew search renders task, province & district filters');
  logout();
});

print(`\n=== FLAGSHIP BRD & SECURITY SUITE: ${passed}/${passed + failed} PASSED (${failed} FAILED) ===`);
if (failed > 0) throw new Error(`${failed} test(s) failed`);
