/**
 * ShrimpMarket — ชุดทดสอบอัตโนมัติครบวงจร (Public Marketplace, Auth, Security, Landed Cost, Deal Flow & KPI)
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
import { calculateLandedCost } from '../src/core/landedCost.js';
import {
  sendRfq,
  transitionDealStatus,
  submitDealThreePartReview,
  approveFarmVerification,
  setBuyerProTier,
  updateSystemSettings,
  computeKpiDashboard,
} from '../src/core/workflow.js';
import { ROLE_MENUS } from '../src/ui/views_portal.js';
import { renderLandingPage } from '../src/ui/views_landing.js';
import { buildAssistantReply, renderChatbotWidget } from '../src/ui/chatbot.js';
import { getLots, createLot, createRFQ, updateDealStatus, payBuyerProInDb } from '../src/services/db.js';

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

resetState();
logout();

test('1. Public Storefront (14 Sample Lots w/ Photos, Zero B2B, Zero Retail/Wholesale, Hidden Calculator, Chatbot)', () => {
  assert(getCurrentSessionUser() === null, 'Must start logged out');
  const state = getState();
  assert(state.lots.length >= 14, `Must have 10-15 sample lots (found ${state.lots.length})`);
  assert(state.lots.every((l) => l.shrimpImage && l.shrimpImage.startsWith('assets/')), 'Every sample lot must have a real image path');
  const html = renderLandingPage(state, { heroSlideIdx: 0, publicFilters: { speciesId: 'all', provinceId: 'all', sizeBand: 'all', listingType: 'all', verifiedOnly: false, search: '' } });
  assert(html.includes('hero-motion-wrap'), 'Ken Burns Hero Motion Slider present');
  assert(html.includes('ecom-filter-sidebar') && html.includes('ecom-product-grid'), 'Storefront sidebar + product grid present');
  assert(html.includes('3 จังหวัดนำร่อง') && html.includes('ฉะเชิงเทรา') && html.includes('ชลบุรี') && html.includes('สมุทรสาคร'), '3 Pilot Provinces shown');
  assert(html.includes('ราคาขาย') && html.includes('ดูสเปก & สั่งจองล็อตนี้'), 'Selling price & CTA button present');
  assert(!html.includes('landedCostForm'), 'Landed Cost Calculator must be HIDDEN before login');
  assert(!html.includes('portal-sidebar'), 'Internal sidebar must be HIDDEN before login');
  assert(html.includes('Admin Portal') && html.includes('#/admin-login'), 'Hidden Admin Portal footer link present');
  for (const forbiddenTerm of ['B2B', 'ค้าปลีก', 'ค้าส่ง', 'Wholesale', 'Retail', 'BR-12', 'KPI', '100,000', 'จสค. 13 หลัก', 'APD']) {
    assert(!html.includes(forbiddenTerm), `Public page must NOT contain forbidden term: ${forbiddenTerm}`);
  }

  const chatHtml = renderChatbotWidget({ open: true, messages: [] });
  assert(chatHtml.includes('chatbot-panel') && buildAssistantReply('ราคาขายกุ้งขาว').includes('ราคาขาย'), 'Compact AI Assistant widget works');
});

test('1b. Database Service Layer (src/services/db.js) & Admin/Super Admin Email+Password Login', () => {
  const lots = getLots();
  assert(lots.length >= 4, 'db.getLots() must return published lots');
  const farmer = quickDemoLogin('u_farmer_01').user;
  const created = createLot(farmer, { speciesId: 'whiteleg', pondName: 'บ่อ DB Test', estimatedVolumeKg: 500, farmPricePerKg: 155, moqKg: 100 });
  assert(created.ok, 'db.createLot() must work');
  const pro = quickDemoLogin('u_buyer_pro').user;
  const rfq = createRFQ(pro, { lotId: created.lot.id, volumeKg: 200 });
  assert(rfq.ok, 'db.createRFQ() must work');
  const upd = updateDealStatus(farmer, rfq.deal.id, 'Quoted');
  assert(upd.ok && upd.deal.status === 'Quoted', 'db.updateDealStatus() must work');
  logout();

  assert(quickDemoLogin('u_admin_01').ok === false, 'Admin quick demo login MUST be blocked');
  assert(quickDemoLogin('u_super_admin').ok === false, 'Super Admin quick demo login MUST be blocked');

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

test('3. Strict Role-Based Menus Isolation (4 Front-Office Quick Login Roles)', () => {
  assert(ROLE_MENUS.farmer.every((m) => !['marketplace', 'kpi_dashboard', 'quote_requests'].includes(m.id)), 'Farmer sees ONLY farmer menus');
  assert(ROLE_MENUS.buyer.every((m) => !['pre_harvest', 'apd_verify', 'kpi_dashboard'].includes(m.id)), 'Buyer sees ONLY buyer menus');
  assert(ROLE_MENUS.crew_leader.every((m) => !['marketplace', 'kpi_dashboard'].includes(m.id)), 'Crew sees ONLY crew menus');
  assert(ROLE_MENUS.transport_provider.every((m) => !['marketplace', 'kpi_dashboard'].includes(m.id)), 'Transport sees ONLY transport menus');
  assert(ROLE_MENUS.admin.some((m) => m.id === 'kpi_dashboard' && m.label.includes('KPI')), 'Admin sees Admin KPI menu');

  for (const id of ['u_farmer_01', 'u_buyer_pro', 'u_crew_01', 'u_transport_01']) {
    const r = quickDemoLogin(id);
    assert(r.ok && getCurrentSessionUser().id === id, `Quick demo login ${id} must work`);
  }
  logout();
});

test('4. Landed Cost Calculator & Freshness Alert (BRD Exact Formula)', () => {
  const s = getState();
  const res = calculateLandedCost({ weightKg: 1000, farmPricePerKg: 150, originProvinceId: 'chachoengsao', destinationProvinceId: 'bangkok', catchingMode: 'pond_lump', iceMode: 'range_brd', boxSizeKg: 30, transportMode: 'cold_truck', tempC: 3.5 }, s);
  assert(res.isRange === true && res.landedCostLow > 165 && res.landedCostHigh < 190, 'Must show BRD range');
  assert(res.freshness.isAlert === false, '2-8C & <6h safe');
  const hot = calculateLandedCost({ weightKg: 500, farmPricePerKg: 150, originProvinceId: 'chachoengsao', destinationProvinceId: 'bangkok', tempC: 10 }, s);
  assert(hot.freshness.isAlert === true && hot.freshness.level === 'danger', 'Temp > 8C triggers danger alert');
});

test('5. End-to-End 10-Status Deal, Mandatory APD, 3-Part Review & Admin Real vs Sample KPI', () => {
  resetState();
  const pro = quickDemoLogin('u_buyer_pro').user;
  const beforeRes = getState().lots.find((l) => l.id === 'lot_001').reservedKg;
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
  assert(submitDealThreePartReview(bPro, rfq.deal.id, { farmScore: 5, crewScore: 5, transportScore: 5 }).ok === true, '3-part review ok');

  const admin = loginWithCredentials({ email: 'admin@shrimpmarket.th', password: 'Admin@2026', adminOnly: true }).user;
  assert(approveFarmVerification(admin, 'u_farmer_02').ok, 'Admin verify farm ok');
  assert(setBuyerProTier(admin, 'u_buyer_free', 'pro').ok, 'Admin activate Pro ok');
  assert(updateSystemSettings(admin, { proMonthlyPrice: 490, partnerTransportFeePerDeal: 150 }).ok, 'Admin update settings ok');

  const kpi = computeKpiDashboard(getState());
  assert(kpi.real.completedDeals === 1 && kpi.real.transportRevenue === 150 && kpi.real.proRevenue === 290, 'Real KPI separated from is_sample');
  logout();
});

test('6. In-App Buyer Pro Payment Checkout (PromptPay QR -> Instant Pro Activation + Digital Receipt)', () => {
  resetState();
  const freeBuyer = quickDemoLogin('u_buyer_free').user;
  assert(freeBuyer.tier === 'free', 'Starts as Buyer Free');
  const payRes = payBuyerProInDb(freeBuyer, { paymentMethod: 'promptpay', referenceNo: 'PP-2026-0001' });
  assert(payRes.ok && payRes.user.tier === 'pro', 'Instant Pro activation after payment');
  assert(payRes.receipt.amount === 290 && payRes.receipt.status === 'verified', 'First month promo 290 THB receipt recorded');
  assert(getState().payments.length === 1 && getState().payments[0].referenceNo === 'PP-2026-0001', 'Receipt persisted in state.payments');
  assert(getCurrentSessionUser().tier === 'pro', 'Session user immediately reflects Pro tier');
  logout();
});

print(`\n=== FLAGSHIP BRD & SECURITY SUITE: ${passed}/${passed + failed} PASSED (${failed} FAILED) ===`);
if (failed > 0) throw new Error(`${failed} test(s) failed`);
