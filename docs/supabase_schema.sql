-- ============================================================================
-- ShrimpMarket001 — Supabase PostgreSQL Schema, RLS Policies, Realtime & Seed
-- Run this entire script in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. USERS TABLE (Farmer, Buyer Free/Pro, Crew Leader, Transport, Admin)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL CHECK (role IN ('farmer', 'buyer', 'crew_leader', 'transport_provider', 'admin', 'super_admin')),
  tier TEXT DEFAULT 'free' CHECK (tier IN ('free', 'pro')),
  name TEXT NOT NULL,
  contact_name TEXT,
  phone TEXT,
  line_id TEXT,
  province_id TEXT DEFAULT 'chachoengsao',
  verified BOOLEAN DEFAULT FALSE,
  apd_submission JSONB DEFAULT '{}'::jsonb,
  rfq_used_this_month INTEGER DEFAULT 0,
  has_used_pro_promo BOOLEAN DEFAULT FALSE,
  pro_monthly_price NUMERIC DEFAULT 0,
  is_sample BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. SHRIMP LOTS TABLE (Pre-harvest & Ready Stock)
CREATE TABLE IF NOT EXISTS public.shrimp_lots (
  id TEXT PRIMARY KEY,
  farmer_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  farmer_name TEXT NOT NULL,
  farmer_verified BOOLEAN DEFAULT FALSE,
  province_id TEXT NOT NULL,
  pond_name TEXT NOT NULL,
  listing_type TEXT NOT NULL CHECK (listing_type IN ('pre_harvest', 'ready_stock')),
  species_id TEXT NOT NULL CHECK (species_id IN ('whiteleg', 'river_prawn', 'black_tiger', 'lobster')),
  size_min_pcs INTEGER NOT NULL,
  size_max_pcs INTEGER NOT NULL,
  size_label TEXT NOT NULL,
  estimated_volume_kg NUMERIC NOT NULL,
  reserved_kg NUMERIC DEFAULT 0,
  actual_weighed_kg NUMERIC,
  farm_price_per_kg NUMERIC NOT NULL,
  moq_kg NUMERIC DEFAULT 100,
  splittable BOOLEAN DEFAULT TRUE,
  harvest_date_start DATE,
  harvest_date_end DATE,
  days_until_harvest INTEGER DEFAULT 0,
  is_promo BOOLEAN DEFAULT FALSE,
  promo_published_hours_ago INTEGER DEFAULT 24,
  status TEXT DEFAULT 'Published',
  shrimp_image TEXT DEFAULT 'assets/shrimp-a1.png',
  notes TEXT,
  is_sample BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. RFQS AND DEALS TABLE (10-Status Deal Lifecycle + Landed Cost + APD)
CREATE TABLE IF NOT EXISTS public.rfqs_and_deals (
  id TEXT PRIMARY KEY,
  lot_id TEXT REFERENCES public.shrimp_lots(id) ON DELETE SET NULL,
  species_id TEXT NOT NULL,
  size_label TEXT NOT NULL,
  farmer_id TEXT,
  farmer_name TEXT NOT NULL,
  farmer_phone TEXT,
  farmer_line TEXT,
  buyer_id TEXT,
  buyer_name TEXT NOT NULL,
  buyer_tier TEXT DEFAULT 'free',
  buyer_phone TEXT,
  origin_province_id TEXT,
  destination_province_id TEXT,
  volume_kg NUMERIC NOT NULL,
  quoted_price_per_kg NUMERIC NOT NULL,
  estimated_landed_low NUMERIC,
  estimated_landed_high NUMERIC,
  transport_mode TEXT DEFAULT 'cold_truck',
  transporter_name TEXT,
  transport_quote_baht NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'RFQ_Sent',
  actual_weighed_kg NUMERIC,
  actual_received_kg NUMERIC,
  recorded_temp_c NUMERIC,
  transit_hours NUMERIC,
  actual_loss_pct NUMERIC,
  apd_number TEXT DEFAULT '',
  reviewed BOOLEAN DEFAULT FALSE,
  audit_trail JSONB DEFAULT '[]'::jsonb,
  is_sample BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. WORKFORCE BOOKINGS TABLE (Catching/Sorting/Packing + Actual Weighing)
CREATE TABLE IF NOT EXISTS public.workforce_bookings (
  id TEXT PRIMARY KEY,
  crew_id TEXT NOT NULL,
  crew_name TEXT NOT NULL,
  lot_id TEXT REFERENCES public.shrimp_lots(id) ON DELETE SET NULL,
  farmer_id TEXT,
  farmer_name TEXT NOT NULL,
  harvest_date DATE NOT NULL,
  estimated_volume_kg NUMERIC NOT NULL,
  rate_amount NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending',
  booked_at TIMESTAMPTZ DEFAULT NOW(),
  deadline_at TIMESTAMPTZ,
  actual_weighing JSONB,
  is_sample BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. TRANSPORT QUOTES TABLE (Cold-Chain Shipping Quotes & Temperature Logs)
CREATE TABLE IF NOT EXISTS public.transport_quotes (
  id TEXT PRIMARY KEY,
  deal_id TEXT REFERENCES public.rfqs_and_deals(id) ON DELETE CASCADE,
  provider_id TEXT,
  provider_name TEXT NOT NULL,
  quote_baht NUMERIC NOT NULL,
  recorded_temp_c NUMERIC,
  transit_status TEXT DEFAULT 'Quoted',
  notes TEXT,
  is_sample BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- ENABLE ROW LEVEL SECURITY (Open Read/Write Policies for Prototype / Testing)
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shrimp_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfqs_and_deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transport_quotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "demo_all_users" ON public.users;
CREATE POLICY "demo_all_users" ON public.users FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "demo_all_shrimp_lots" ON public.shrimp_lots;
CREATE POLICY "demo_all_shrimp_lots" ON public.shrimp_lots FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "demo_all_rfqs_and_deals" ON public.rfqs_and_deals;
CREATE POLICY "demo_all_rfqs_and_deals" ON public.rfqs_and_deals FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "demo_all_workforce_bookings" ON public.workforce_bookings;
CREATE POLICY "demo_all_workforce_bookings" ON public.workforce_bookings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "demo_all_transport_quotes" ON public.transport_quotes;
CREATE POLICY "demo_all_transport_quotes" ON public.transport_quotes FOR ALL USING (true) WITH CHECK (true);

-- ============================================================================
-- ENABLE SUPABASE REALTIME FOR ALL 5 TABLES
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'shrimp_lots') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.shrimp_lots;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'rfqs_and_deals') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rfqs_and_deals;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'workforce_bookings') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workforce_bookings;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'transport_quotes') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transport_quotes;
  END IF;
END $$;

-- ============================================================================
-- INITIAL SAMPLE SEED DATA (is_sample = true per BR-18)
-- ============================================================================
INSERT INTO public.users (id, username, role, tier, name, contact_name, phone, line_id, province_id, verified, is_sample)
VALUES
  ('u_farmer_01', 'farmer01', 'farmer', 'free', 'ฟาร์มบางปะกง อควาคัลเจอร์', 'คุณสมชาย ใจดี', '081-456-7890', '@bangpakong_farm', 'chachoengsao', true, true),
  ('u_farmer_02', 'farmer02', 'farmer', 'free', 'ฟาร์มกุ้งทะเลพนัสนิคม ชลบุรี', 'คุณวิภาดา ทะเลใส', '089-222-3344', '@phanat_shrimp', 'chonburi', false, true),
  ('u_buyer_free', 'buyerfree', 'buyer', 'free', 'ร้านอาหารริมทะเล ซีฟู้ด', 'คุณนภา ครัวสด', '086-111-2233', '@rimtalay_bkk', 'bangkok', true, true),
  ('u_buyer_pro', 'buyerpro', 'buyer', 'pro', 'บจก. ซีฟู้ดเซ็นทรัล เทรดดิ้ง', 'คุณธนพล กิจรุ่งเรือง', '082-999-8877', '@seafoodcentral_pro', 'bangkok', true, true),
  ('u_crew_01', 'crew01', 'crew_leader', 'free', 'ทีมจับกุ้งบางปะกงมืออาชีพ', 'หัวหน้าทีม เอกชัย', '084-555-6677', '@crew_bangpakong', 'chachoengsao', true, true),
  ('u_transport_01', 'trans01', 'transport_provider', 'free', 'อีสเทิร์น โคลด์เชน โลจิสติกส์', 'คุณกิตติ โลจิสติกส์', '085-777-8899', '@eastern_coldchain', 'chonburi', true, true),
  ('u_admin_01', 'admin', 'admin', 'pro', 'ทีมปฏิบัติการ ShrimpMarket', 'Admin ทีมตรวจสอบ', '02-000-1122', '@shrimpmarket_oa', 'bangkok', true, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.shrimp_lots (
  id, farmer_id, farmer_name, farmer_verified, province_id, pond_name, listing_type,
  species_id, size_min_pcs, size_max_pcs, size_label, estimated_volume_kg, reserved_kg,
  farm_price_per_kg, moq_kg, splittable, harvest_date_start, harvest_date_end,
  days_until_harvest, is_promo, promo_published_hours_ago, status, shrimp_image, notes, is_sample
)
VALUES
  ('lot_001', 'u_farmer_01', 'ฟาร์มบางปะกง อควาคัลเจอร์', true, 'chachoengsao', 'บ่อ 2 (ระบบน้ำหมุนเวียน)', 'pre_harvest', 'whiteleg', 45, 55, '45–55 ตัว/กก.', 3000, 1500, 150, 200, true, '2026-12-18', '2026-12-20', 11, true, 4, 'Published', 'assets/shrimp-a1.png', 'กุ้งขาวแวนนาไมเลี้ยงความเค็ม 15 ppt เปลือกแข็ง เนื้อแน่น', true),
  ('lot_002', 'u_farmer_01', 'ฟาร์มบางปะกง อควาคัลเจอร์', true, 'chachoengsao', 'บ่อ 5 (พร้อมจับรอบเช้า)', 'pre_harvest', 'whiteleg', 38, 42, '38–42 ตัว/กก.', 1800, 500, 170, 150, true, '2026-12-12', '2026-12-13', 5, false, 20, 'Published', 'assets/shrimp-s2.png', 'กุ้งไซส์ใหญ่คัดพิเศษ เหมาะสำหรับโรงแรมและร้านอาหาร', true),
  ('lot_003', 'u_farmer_02', 'ฟาร์มกุ้งทะเลพนัสนิคม ชลบุรี', false, 'chonburi', 'บ่อ A1', 'ready_stock', 'black_tiger', 20, 25, '20–25 ตัว/กก.', 600, 0, 315, 100, true, '2026-12-07', '2026-12-08', 0, false, 18, 'Published', 'assets/shrimp-s2.png', 'กุ้งกุลาดำลายชัด สดพร้อมน็อกน้ำแข็งส่งทันที', true),
  ('lot_004', 'u_farmer_01', 'ฟาร์มกุ้งแม่น้ำสมุทรสาคร (เครือข่าย)', true, 'samut_sakhon', 'บ่อแม่น้ำ 3', 'pre_harvest', 'river_prawn', 12, 15, '12–15 ตัว/กก.', 900, 200, 365, 80, true, '2026-12-11', '2026-12-12', 4, false, 24, 'Published', 'assets/shrimp-s1.png', 'กุ้งก้ามกรามมันแก้วคัดไซส์ พร้อมส่งห้องเย็น', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.rfqs_and_deals (
  id, lot_id, species_id, size_label, farmer_id, farmer_name, farmer_phone, farmer_line,
  buyer_id, buyer_name, buyer_tier, buyer_phone, origin_province_id, destination_province_id,
  volume_kg, quoted_price_per_kg, estimated_landed_low, estimated_landed_high,
  transport_mode, transporter_name, transport_quote_baht, status, recorded_temp_c, transit_hours, is_sample
)
VALUES
  ('deal_001', 'lot_001', 'whiteleg', '45–55 ตัว/กก.', 'u_farmer_01', 'ฟาร์มบางปะกง อควาคัลเจอร์', '081-456-7890', '@bangpakong_farm', 'u_buyer_pro', 'บจก. ซีฟู้ดเซ็นทรัล เทรดดิ้ง', 'pro', '082-999-8877', 'chachoengsao', 'bangkok', 1500, 150, 171.20, 182.45, 'cold_truck', 'อีสเทิร์น โคลด์เชน โลจิสติกส์', 2800, 'Confirmed', 3.2, 2.1, true),
  ('deal_002', 'lot_002', 'whiteleg', '38–42 ตัว/กก.', 'u_farmer_01', 'ฟาร์มบางปะกง อควาคัลเจอร์', '081-456-7890', '@bangpakong_farm', 'u_buyer_free', 'ร้านอาหารริมทะเล ซีฟู้ด', 'free', '086-111-2233', 'chachoengsao', 'bangkok', 500, 170, 193.40, 204.80, 'cold_truck', 'อีสเทิร์น โคลด์เชน โลจิสติกส์', 1875, 'Delivered', 3.5, 2.3, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.workforce_bookings (id, crew_id, crew_name, lot_id, farmer_id, farmer_name, harvest_date, estimated_volume_kg, rate_amount, status, deadline_at, is_sample)
VALUES
  ('cb_001', 'crew_01', 'ทีมจับกุ้งบางปะกงมืออาชีพ', 'lot_001', 'u_farmer_01', 'ฟาร์มบางปะกง อควาคัลเจอร์', '2026-12-19', 3000, 6000, 'Pending', NOW() + INTERVAL '24 hours', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.transport_quotes (id, deal_id, provider_id, provider_name, quote_baht, recorded_temp_c, transit_status, notes, is_sample)
VALUES
  ('tq_001', 'deal_001', 'u_transport_01', 'อีสเทิร์น โคลด์เชน โลจิสติกส์', 2800, 3.2, 'Confirmed', 'รถห้องเย็น 6 ล้อ คุมอุณหภูมิ 2–4°C ฉะเชิงเทรา → กทม.', true)
ON CONFLICT (id) DO NOTHING;
