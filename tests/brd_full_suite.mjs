/**
 * ShrimpMarket — Flagship Auth, Role Isolation, Zero-Emoji & BRD Full Verification Suite
 */

import { resetState, getState } from '../src/core/store.js';
import {
  validatePassword,
  registerAccount,
  loginWithCredentials,
  quickDemoLogin,
  getCurrentSessionUser,
  logout,
} from '../src/core/auth.js';
import { calculateLandedCost } from '../src/core/landedCost.js';
import {
  isLotVisibleToUser,
  sendRfq,
  transitionDealStatus,
  bookCrewForLot,
  respondCrewBooking,
  recordHarvestActualWeighing,
  submitDealThreePartReview,
  approveFarmVerification,
  setBuyerProTier,
  updateSystemSettings,
  computeKpiDashboard,
} from '../src/core/workflow.js';
import { ROLE_MENUS } from '../src/ui/views_portal.js';
import { renderLandingPage } from '../src/ui/views_landing.js';
import { getLots, createLot, createRFQ, updateDealStatus } from '../src/services/db.js';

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

test('1. Strict Auth Gate, Friendly Public Landing Page (Zero Internal Jargon) & Mobile Comparison Cards', () => {
  assert(getCurrentSessionUser() === null, 'Must start logged out');
  const html = renderLandingPage(getState(), 0);
  assert(html.includes('ตลาดกลางซื้อขายกุ้งออนไลน์ ค้นหาล็อตกุ้งสดจากฟาร์ม เทียบต้นทุนถึงมือก่อนตัดสินใจ'), 'Friendly main headline present');
  assert(html.includes('เข้าสู่ระบบเพื่อขอใบเสนอราคา'), 'Public marketplace preview CTA present');
  assert(html.includes('compare-mobile-card'), 'Mobile stacked comparison cards present');
  assert(!html.includes('portal-sidebar'), 'Must NOT show internal sidebar before login');
  for (const forbiddenTerm of ['BR-12', '10 สถานะ', 'จสค. 13 หลัก', 'APD', 'Pre-Harvest Planning Platform']) {
    assert(!html.includes(forbiddenTerm), `Landing page must NOT contain internal jargon: ${forbiddenTerm}`);
  }
});

test('1b. Database Service Layer (src/services/db.js) & Admin Manual Login Only', () => {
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
  const adminLogin = loginWithCredentials({ username: 'admin', password: 'Admin.2026' });
  assert(adminLogin.ok && adminLogin.user.role === 'admin', 'Admin must still log in via credentials');
  logout();
});

test('2. Strict Password Policy (8-10 chars ONLY + Letter + Digit + Special) & 3-Strike 5-Min Lockout', () => {
  assert(validatePassword('Ab1.def').valid === false, '7 chars must fail');
  assert(validatePassword('Ab1.defghij').valid === false, '11 chars must fail');
  assert(validatePassword('Abcdef12').valid === false, 'Missing special char must fail');
  assert(validatePassword('Abcdefg.').valid === false, 'Missing digit must fail');
  assert(validatePassword('1234567.').valid === false, 'Missing English letter must fail');
  assert(validatePassword('Farm.2026').valid === true, '9 chars valid password must pass');

  const reg = registerAccount({ username: 'newfarm1', name: 'ฟาร์มทดสอบ', phone: '081-000-1111', provinceId: 'chachoengsao', role: 'farmer', password: 'Test.2026' });
  assert(reg.ok === true && reg.user.role === 'farmer', 'Valid registration must succeed');
  logout();

  const t0 = 1700000000000;
  assert(loginWithCredentials({ username: 'newfarm1', password: 'Wrong.11', now: t0 }).ok === false, 'Strike 1 fail');
  assert(loginWithCredentials({ username: 'newfarm1', password: 'Wrong.22', now: t0 + 1000 }).ok === false, 'Strike 2 fail');
  const strike3 = loginWithCredentials({ username: 'newfarm1', password: 'Wrong.33', now: t0 + 2000 });
  assert(strike3.ok === false && strike3.code === 'ACCOUNT_LOCKED', 'Strike 3 must lock account for 5 minutes');
  const blockedCorrect = loginWithCredentials({ username: 'newfarm1', password: 'Test.2026', now: t0 + 60000 });
  assert(blockedCorrect.ok === false && blockedCorrect.code === 'ACCOUNT_LOCKED', 'Even correct password blocked during 5-min lockout');
  const unlocked = loginWithCredentials({ username: 'newfarm1', password: 'Test.2026', now: t0 + 5 * 60 * 1000 + 3000 });
  assert(unlocked.ok === true, 'Must unlock automatically after 5 minutes');
  assert(getState().securityLogs.some((l) => l.event === 'ACCOUNT_LOCKED'), 'Security log must record lockout');
  logout();
});

test('3. Strict Role-Based Menus Isolation (6 Demo Quick-Login Accounts)', () => {
  assert(ROLE_MENUS.farmer.every((m) => !['marketplace', 'kpi_dashboard', 'quote_requests'].includes(m.id)), 'Farmer sees ONLY farmer menus');
  assert(ROLE_MENUS.buyer.every((m) => !['pre_harvest', 'apd_verify', 'kpi_dashboard'].includes(m.id)), 'Buyer sees ONLY buyer menus');
  assert(ROLE_MENUS.crew_leader.every((m) => !['marketplace', 'kpi_dashboard'].includes(m.id)), 'Crew sees ONLY crew menus');
  assert(ROLE_MENUS.transport_provider.every((m) => !['marketplace', 'kpi_dashboard'].includes(m.id)), 'Transport sees ONLY transport menus');
  assert(ROLE_MENUS.admin.some((m) => m.id === 'kpi_dashboard' && m.label.includes('KPI')), 'Admin sees Admin KPI menu');

  for (const id of ['u_farmer_01', 'u_buyer_free', 'u_buyer_pro', 'u_crew_01', 'u_transport_01', 'u_admin_01']) {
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

test('5. End-to-End 10-Status Deal, Mandatory APD (BR-19), 3-Part Review & Admin Real vs Sample KPI (BR-18)', () => {
  resetState();
  const pro = quickDemoLogin('u_buyer_pro').user;
  const rfq = sendRfq(pro, { lotId: 'lot_001', volumeKg: 300 });
  assert(rfq.ok, 'Pro RFQ succeeds');
  const farmer = quickDemoLogin('u_farmer_01').user;
  assert(transitionDealStatus(farmer, rfq.deal.id, 'Quoted').ok, 'Quoted ok');
  assert(transitionDealStatus(farmer, rfq.deal.id, 'Confirmed').ok, 'Confirmed ok');
  transitionDealStatus(farmer, rfq.deal.id, 'Harvest_In_Progress', { actualWeighedKg: 300 });
  transitionDealStatus(farmer, rfq.deal.id, 'Packing_Ready');
  const tr = quickDemoLogin('u_transport_01').user;
  transitionDealStatus(tr, rfq.deal.id, 'In_Transit', { recordedTempC: 3.1 });
  transitionDealStatus(tr, rfq.deal.id, 'Delivered', { recordedTempC: 3.3 });

  const bPro = quickDemoLogin('u_buyer_pro').user;
  assert(transitionDealStatus(bPro, rfq.deal.id, 'Completed', { actualReceivedKg: 294, apdNumber: '' }).ok === false, 'Marine shrimp requires APD');
  assert(transitionDealStatus(bPro, rfq.deal.id, 'Completed', { actualReceivedKg: 294, apdNumber: 'APD-69-123456' }).ok === true, 'Completed with APD ok');
  assert(submitDealThreePartReview(bPro, rfq.deal.id, { farmScore: 5, crewScore: 5, transportScore: 5 }).ok === true, '3-part review ok');

  const admin = quickDemoLogin('u_admin_01').user;
  assert(approveFarmVerification(admin, 'u_farmer_02').ok, 'Admin verify farm ok');
  assert(setBuyerProTier(admin, 'u_buyer_free', 'pro').ok, 'Admin activate Pro ok');
  assert(updateSystemSettings(admin, { proMonthlyPrice: 490, partnerTransportFeePerDeal: 150 }).ok, 'Admin update settings ok');

  const kpi = computeKpiDashboard(getState());
  assert(kpi.real.completedDeals === 1 && kpi.real.transportRevenue === 150 && kpi.real.proRevenue === 290, 'Real KPI separated from is_sample');
  logout();
});

print(`\n=== FLAGSHIP BRD & SECURITY SUITE: ${passed}/${passed + failed} PASSED (${failed} FAILED) ===`);
if (failed > 0) throw new Error(`${failed} test(s) failed`);
