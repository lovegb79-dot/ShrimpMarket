/**
 * ShrimpMarket — ข้อมูลครบทั้ง 77 จังหวัดของประเทศไทย
 * - 3 อันดับแรกเป็นจังหวัดนำร่อง (Pilot Provinces): ฉะเชิงเทรา, ชลบุรี, ระยอง (ค่าเริ่มต้น: ฉะเชิงเทรา)
 * - ลำดับถัดมา 74 จังหวัด เรียงตามตัวอักษรภาษาไทย ก–ฮ
 * - ทุกจังหวัดมีพิกัด (lat, lng) และภูมิภาค (region) ครบถ้วนสำหรับการคำนวณระยะทางและ Landed Cost
 */

export const PILOT_PROVINCE_ORDER = Object.freeze(['chachoengsao', 'chonburi', 'rayong']);

export const DEFAULT_PROVINCE_ID = 'chachoengsao';

export const REGION_FALLBACK_COORDS = Object.freeze({
  ตะวันออก: { lat: 13.3611, lng: 101.0779 },
  กลาง: { lat: 13.7563, lng: 100.5018 },
  ตะวันตก: { lat: 13.5283, lng: 99.8134 },
  เหนือ: { lat: 18.7883, lng: 98.9853 },
  อีสาน: { lat: 16.4419, lng: 102.8359 },
  ใต้: { lat: 8.4304, lng: 99.9631 },
});

const PILOT_PROVINCES = [
  { id: 'chachoengsao', nameTh: 'ฉะเชิงเทรา', region: 'ตะวันออก', isPilot: true, lat: 13.6904, lng: 101.0779 },
  { id: 'chonburi', nameTh: 'ชลบุรี', region: 'ตะวันออก', isPilot: true, lat: 13.3611, lng: 100.9847 },
  { id: 'rayong', nameTh: 'ระยอง', region: 'ตะวันออก', isPilot: true, lat: 12.6833, lng: 101.2378 },
];

const OTHER_74_PROVINCES_RAW = [
  { id: 'krabi', nameTh: 'กระบี่', region: 'ใต้', isPilot: false, lat: 8.0863, lng: 98.9063 },
  { id: 'bangkok', nameTh: 'กรุงเทพมหานคร', region: 'กลาง', isPilot: false, lat: 13.7563, lng: 100.5018 },
  { id: 'kanchanaburi', nameTh: 'กาญจนบุรี', region: 'ตะวันตก', isPilot: false, lat: 14.0228, lng: 99.5328 },
  { id: 'kalasin', nameTh: 'กาฬสินธุ์', region: 'อีสาน', isPilot: false, lat: 16.4314, lng: 103.5059 },
  { id: 'kamphaeng_phet', nameTh: 'กำแพงเพชร', region: 'กลาง', isPilot: false, lat: 16.4828, lng: 99.5227 },
  { id: 'khon_kaen', nameTh: 'ขอนแก่น', region: 'อีสาน', isPilot: false, lat: 16.4419, lng: 102.8359 },
  { id: 'chanthaburi', nameTh: 'จันทบุรี', region: 'ตะวันออก', isPilot: false, lat: 12.6114, lng: 102.1039 },
  { id: 'chai_nat', nameTh: 'ชัยนาท', region: 'กลาง', isPilot: false, lat: 15.1852, lng: 100.1251 },
  { id: 'chaiyaphum', nameTh: 'ชัยภูมิ', region: 'อีสาน', isPilot: false, lat: 15.8068, lng: 102.0315 },
  { id: 'chumphon', nameTh: 'ชุมพร', region: 'ใต้', isPilot: false, lat: 10.4930, lng: 99.1800 },
  { id: 'chiang_rai', nameTh: 'เชียงราย', region: 'เหนือ', isPilot: false, lat: 19.9105, lng: 99.8406 },
  { id: 'chiang_mai', nameTh: 'เชียงใหม่', region: 'เหนือ', isPilot: false, lat: 18.7883, lng: 98.9853 },
  { id: 'trang', nameTh: 'ตรัง', region: 'ใต้', isPilot: false, lat: 7.5563, lng: 99.6114 },
  { id: 'trat', nameTh: 'ตราด', region: 'ตะวันออก', isPilot: false, lat: 12.2428, lng: 102.5175 },
  { id: 'tak', nameTh: 'ตาก', region: 'ตะวันตก', isPilot: false, lat: 16.8840, lng: 99.1258 },
  { id: 'nakhon_nayok', nameTh: 'นครนายก', region: 'กลาง', isPilot: false, lat: 14.2069, lng: 101.2131 },
  { id: 'nakhon_pathom', nameTh: 'นครปฐม', region: 'กลาง', isPilot: false, lat: 13.8199, lng: 100.0622 },
  { id: 'nakhon_phanom', nameTh: 'นครพนม', region: 'อีสาน', isPilot: false, lat: 17.3920, lng: 104.7695 },
  { id: 'nakhon_ratchasima', nameTh: 'นครราชสีมา', region: 'อีสาน', isPilot: false, lat: 14.9799, lng: 102.0978 },
  { id: 'nakhon_si_thammarat', nameTh: 'นครศรีธรรมราช', region: 'ใต้', isPilot: false, lat: 8.4304, lng: 99.9631 },
  { id: 'nakhon_sawan', nameTh: 'นครสวรรค์', region: 'กลาง', isPilot: false, lat: 15.7030, lng: 100.1372 },
  { id: 'nonthaburi', nameTh: 'นนทบุรี', region: 'กลาง', isPilot: false, lat: 13.8621, lng: 100.5144 },
  { id: 'narathiwat', nameTh: 'นราธิวาส', region: 'ใต้', isPilot: false, lat: 6.4255, lng: 101.8253 },
  { id: 'nan', nameTh: 'น่าน', region: 'เหนือ', isPilot: false, lat: 18.7756, lng: 100.7730 },
  { id: 'bueng_kan', nameTh: 'บึงกาฬ', region: 'อีสาน', isPilot: false, lat: 18.3609, lng: 103.6464 },
  { id: 'buriram', nameTh: 'บุรีรัมย์', region: 'อีสาน', isPilot: false, lat: 14.9930, lng: 103.1029 },
  { id: 'pathum_thani', nameTh: 'ปทุมธานี', region: 'กลาง', isPilot: false, lat: 14.0208, lng: 100.5250 },
  { id: 'prachuap_khiri_khan', nameTh: 'ประจวบคีรีขันธ์', region: 'ตะวันตก', isPilot: false, lat: 11.8126, lng: 99.7957 },
  { id: 'prachinburi', nameTh: 'ปราจีนบุรี', region: 'ตะวันออก', isPilot: false, lat: 14.0509, lng: 101.3727 },
  { id: 'pattani', nameTh: 'ปัตตานี', region: 'ใต้', isPilot: false, lat: 6.8695, lng: 101.2505 },
  { id: 'phra_nakhon_si_ayutthaya', nameTh: 'พระนครศรีอยุธยา', region: 'กลาง', isPilot: false, lat: 14.3532, lng: 100.5689 },
  { id: 'phayao', nameTh: 'พะเยา', region: 'เหนือ', isPilot: false, lat: 19.1665, lng: 99.9019 },
  { id: 'phang_nga', nameTh: 'พังงา', region: 'ใต้', isPilot: false, lat: 8.4501, lng: 98.5255 },
  { id: 'phatthalung', nameTh: 'พัทลุง', region: 'ใต้', isPilot: false, lat: 7.6167, lng: 100.0740 },
  { id: 'phichit', nameTh: 'พิจิตร', region: 'กลาง', isPilot: false, lat: 16.4429, lng: 100.3487 },
  { id: 'phitsanulok', nameTh: 'พิษณุโลก', region: 'กลาง', isPilot: false, lat: 16.8211, lng: 100.2659 },
  { id: 'phetchaburi', nameTh: 'เพชรบุรี', region: 'ตะวันตก', isPilot: false, lat: 13.1119, lng: 99.9398 },
  { id: 'phetchabun', nameTh: 'เพชรบูรณ์', region: 'กลาง', isPilot: false, lat: 16.4190, lng: 101.1591 },
  { id: 'phrae', nameTh: 'แพร่', region: 'เหนือ', isPilot: false, lat: 18.1446, lng: 100.1403 },
  { id: 'phuket', nameTh: 'ภูเก็ต', region: 'ใต้', isPilot: false, lat: 7.8804, lng: 98.3923 },
  { id: 'maha_sarakham', nameTh: 'มหาสารคาม', region: 'อีสาน', isPilot: false, lat: 16.1851, lng: 103.3026 },
  { id: 'mukdahan', nameTh: 'มุกดาหาร', region: 'อีสาน', isPilot: false, lat: 16.5424, lng: 104.7209 },
  { id: 'mae_hong_son', nameTh: 'แม่ฮ่องสอน', region: 'เหนือ', isPilot: false, lat: 19.3020, lng: 97.9654 },
  { id: 'yasothon', nameTh: 'ยโสธร', region: 'อีสาน', isPilot: false, lat: 15.7926, lng: 104.1453 },
  { id: 'yala', nameTh: 'ยะลา', region: 'ใต้', isPilot: false, lat: 6.5411, lng: 101.2804 },
  { id: 'roi_et', nameTh: 'ร้อยเอ็ด', region: 'อีสาน', isPilot: false, lat: 16.0538, lng: 103.6520 },
  { id: 'ranong', nameTh: 'ระนอง', region: 'ใต้', isPilot: false, lat: 9.9529, lng: 98.6085 },
  { id: 'ratchaburi', nameTh: 'ราชบุรี', region: 'ตะวันตก', isPilot: false, lat: 13.5283, lng: 99.8134 },
  { id: 'lopburi', nameTh: 'ลพบุรี', region: 'กลาง', isPilot: false, lat: 14.7995, lng: 100.6534 },
  { id: 'lampang', nameTh: 'ลำปาง', region: 'เหนือ', isPilot: false, lat: 18.2888, lng: 99.4909 },
  { id: 'lamphun', nameTh: 'ลำพูน', region: 'เหนือ', isPilot: false, lat: 18.5745, lng: 99.0087 },
  { id: 'loei', nameTh: 'เลย', region: 'อีสาน', isPilot: false, lat: 17.4860, lng: 101.7223 },
  { id: 'si_sa_ket', nameTh: 'ศรีสะเกษ', region: 'อีสาน', isPilot: false, lat: 15.1186, lng: 104.3220 },
  { id: 'sakon_nakhon', nameTh: 'สกลนคร', region: 'อีสาน', isPilot: false, lat: 17.1546, lng: 104.1348 },
  { id: 'songkhla', nameTh: 'สงขลา', region: 'ใต้', isPilot: false, lat: 7.1898, lng: 100.5954 },
  { id: 'satun', nameTh: 'สตูล', region: 'ใต้', isPilot: false, lat: 6.6238, lng: 100.0674 },
  { id: 'samut_prakan', nameTh: 'สมุทรปราการ', region: 'กลาง', isPilot: false, lat: 13.5991, lng: 100.5998 },
  { id: 'samut_songkhram', nameTh: 'สมุทรสงคราม', region: 'กลาง', isPilot: false, lat: 13.4098, lng: 100.0023 },
  { id: 'samut_sakhon', nameTh: 'สมุทรสาคร', region: 'กลาง', isPilot: false, lat: 13.5475, lng: 100.2744 },
  { id: 'sa_kaeo', nameTh: 'สระแก้ว', region: 'ตะวันออก', isPilot: false, lat: 13.8240, lng: 102.0646 },
  { id: 'saraburi', nameTh: 'สระบุรี', region: 'กลาง', isPilot: false, lat: 14.5289, lng: 100.9101 },
  { id: 'sing_buri', nameTh: 'สิงห์บุรี', region: 'กลาง', isPilot: false, lat: 14.8936, lng: 100.3967 },
  { id: 'sukhothai', nameTh: 'สุโขทัย', region: 'กลาง', isPilot: false, lat: 17.0056, lng: 99.8264 },
  { id: 'suphan_buri', nameTh: 'สุพรรณบุรี', region: 'กลาง', isPilot: false, lat: 14.4745, lng: 100.1177 },
  { id: 'surat_thani', nameTh: 'สุราษฎร์ธานี', region: 'ใต้', isPilot: false, lat: 9.1382, lng: 99.3215 },
  { id: 'surin', nameTh: 'สุรินทร์', region: 'อีสาน', isPilot: false, lat: 14.8829, lng: 103.4937 },
  { id: 'nong_khai', nameTh: 'หนองคาย', region: 'อีสาน', isPilot: false, lat: 17.8783, lng: 102.7420 },
  { id: 'nong_bua_lam_phu', nameTh: 'หนองบัวลำภู', region: 'อีสาน', isPilot: false, lat: 17.2218, lng: 102.4260 },
  { id: 'ang_thong', nameTh: 'อ่างทอง', region: 'กลาง', isPilot: false, lat: 14.5896, lng: 100.4551 },
  { id: 'amnat_charoen', nameTh: 'อำนาจเจริญ', region: 'อีสาน', isPilot: false, lat: 15.8657, lng: 104.6258 },
  { id: 'udon_thani', nameTh: 'อุดรธานี', region: 'อีสาน', isPilot: false, lat: 17.4138, lng: 102.7872 },
  { id: 'uttaradit', nameTh: 'อุตรดิตถ์', region: 'เหนือ', isPilot: false, lat: 17.6201, lng: 100.0993 },
  { id: 'uthai_thani', nameTh: 'อุทัยธานี', region: 'กลาง', isPilot: false, lat: 15.3835, lng: 100.0246 },
  { id: 'ubon_ratchathani', nameTh: 'อุบลราชธานี', region: 'อีสาน', isPilot: false, lat: 15.2448, lng: 104.8473 },
];

const OTHER_74_SORTED = [...OTHER_74_PROVINCES_RAW].sort((a, b) =>
  a.nameTh.localeCompare(b.nameTh, 'th')
);

/**
 * รายชื่อ 77 จังหวัดครบถ้วน: 3 จังหวัดนำร่อง (ฉะเชิงเทรา, ชลบุรี, ระยอง) + 74 จังหวัดเรียง ก–ฮ
 */
export const THAILAND_PROVINCES = Object.freeze([
  ...PILOT_PROVINCES,
  ...OTHER_74_SORTED,
]);

/**
 * รวมรายชื่อจังหวัดใน state กับรายชื่อมาตรฐาน 77 จังหวัด โดยจัดลำดับ 3 จังหวัดนำร่องไว้บนสุดเสมอ
 */
export function getOrderedProvinces(stateProvinces = []) {
  const byId = new Map();
  for (const p of THAILAND_PROVINCES) {
    byId.set(p.id, { ...p });
  }
  if (Array.isArray(stateProvinces)) {
    for (const p of stateProvinces) {
      if (!p || !p.id || !p.nameTh) continue;
      if (!byId.has(p.id)) {
        const fb = REGION_FALLBACK_COORDS[p.region] || REGION_FALLBACK_COORDS.กลาง;
        byId.set(p.id, {
          ...p,
          isPilot: PILOT_PROVINCE_ORDER.includes(p.id),
          lat: Number.isFinite(Number(p.lat)) ? Number(p.lat) : fb.lat,
          lng: Number.isFinite(Number(p.lng)) ? Number(p.lng) : fb.lng,
        });
      }
    }
  }

  const pilots = PILOT_PROVINCE_ORDER.map((id) => byId.get(id)).filter(Boolean);
  const pilotSet = new Set(PILOT_PROVINCE_ORDER);
  const others = Array.from(byId.values())
    .filter((p) => !pilotSet.has(p.id))
    .sort((a, b) => a.nameTh.localeCompare(b.nameTh, 'th'));

  return [...pilots, ...others];
}
