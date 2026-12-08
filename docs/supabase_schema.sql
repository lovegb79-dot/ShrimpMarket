-- ============================================================================
-- ShrimpMarket001 — Supabase PostgreSQL Schema (100% Data Dictionary Synced)
-- Source: docs/reference/ShrimpMarket Data Dictionary.xlsx (46 Tables, 29 Enums)
-- Run this entire script in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- ============================================================================
-- 0. DROP EXISTING TABLES & ENUMS (Clean re-run without duplicate errors)
-- ============================================================================
DROP TABLE IF EXISTS public.market_reference_prices CASCADE;
DROP TABLE IF EXISTS public.transport_quotes CASCADE;
DROP TABLE IF EXISTS public.workforce_bookings CASCADE;
DROP TABLE IF EXISTS public.rfqs_and_deals CASCADE;
DROP TABLE IF EXISTS public.shrimp_lots CASCADE;
DROP TABLE IF EXISTS public.kpi_targets CASCADE;
DROP TABLE IF EXISTS public.payments_records CASCADE;
DROP TABLE IF EXISTS public.subscriptions CASCADE;
DROP TABLE IF EXISTS public.subscription_plans CASCADE;
DROP TABLE IF EXISTS public.price_history CASCADE;
DROP TABLE IF EXISTS public.review_reports CASCADE;
DROP TABLE IF EXISTS public.reviews CASCADE;
DROP TABLE IF EXISTS public.qc_records CASCADE;
DROP TABLE IF EXISTS public.shipments CASCADE;
DROP TABLE IF EXISTS public.delivery_rounds CASCADE;
DROP TABLE IF EXISTS public.shipping_quotes CASCADE;
DROP TABLE IF EXISTS public.provider_service_areas CASCADE;
DROP TABLE IF EXISTS public.shipping_providers CASCADE;
DROP TABLE IF EXISTS public.crew_bookings CASCADE;
DROP TABLE IF EXISTS public.crew_availability CASCADE;
DROP TABLE IF EXISTS public.crew_service_areas CASCADE;
DROP TABLE IF EXISTS public.crews CASCADE;
DROP TABLE IF EXISTS public.contact_logs CASCADE;
DROP TABLE IF EXISTS public.deal_status_history CASCADE;
DROP TABLE IF EXISTS public.deals CASCADE;
DROP TABLE IF EXISTS public.rfq_responses CASCADE;
DROP TABLE IF EXISTS public.rfq_requests CASCADE;
DROP TABLE IF EXISTS public.cost_components CASCADE;
DROP TABLE IF EXISTS public.cost_estimates CASCADE;
DROP TABLE IF EXISTS public.cost_reference_rates CASCADE;
DROP TABLE IF EXISTS public.price_sources CASCADE;
DROP TABLE IF EXISTS public.matches CASCADE;
DROP TABLE IF EXISTS public.buyer_demands CASCADE;
DROP TABLE IF EXISTS public.saved_searches CASCADE;
DROP TABLE IF EXISTS public.favorites CASCADE;
DROP TABLE IF EXISTS public.product_images CASCADE;
DROP TABLE IF EXISTS public.products CASCADE;
DROP TABLE IF EXISTS public.harvest_plans CASCADE;
DROP TABLE IF EXISTS public.shrimp_sizes CASCADE;
DROP TABLE IF EXISTS public.shrimp_types CASCADE;
DROP TABLE IF EXISTS public.system_settings CASCADE;
DROP TABLE IF EXISTS public.admin_logs CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.buyer_profiles CASCADE;
DROP TABLE IF EXISTS public.farm_documents CASCADE;
DROP TABLE IF EXISTS public.farm_ponds CASCADE;
DROP TABLE IF EXISTS public.farm_verifications CASCADE;
DROP TABLE IF EXISTS public.farms CASCADE;
DROP TABLE IF EXISTS public.user_roles CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;
DROP TABLE IF EXISTS public.locations CASCADE;

DROP TYPE IF EXISTS public.verification_status CASCADE;
DROP TYPE IF EXISTS public.subscription_status CASCADE;
DROP TYPE IF EXISTS public.size_unit CASCADE;
DROP TYPE IF EXISTS public.shipping_mode CASCADE;
DROP TYPE IF EXISTS public.shipment_status CASCADE;
DROP TYPE IF EXISTS public.rfq_status CASCADE;
DROP TYPE IF EXISTS public.reviewee_type CASCADE;
DROP TYPE IF EXISTS public.review_status CASCADE;
DROP TYPE IF EXISTS public.rate_type CASCADE;
DROP TYPE IF EXISTS public.quote_status CASCADE;
DROP TYPE IF EXISTS public.qc_stage CASCADE;
DROP TYPE IF EXISTS public.provider_type CASCADE;
DROP TYPE IF EXISTS public.product_status CASCADE;
DROP TYPE IF EXISTS public.price_kind CASCADE;
DROP TYPE IF EXISTS public.plan_audience CASCADE;
DROP TYPE IF EXISTS public.payment_status CASCADE;
DROP TYPE IF EXISTS public.notification_channel CASCADE;
DROP TYPE IF EXISTS public.match_status CASCADE;
DROP TYPE IF EXISTS public.listing_kind CASCADE;
DROP TYPE IF EXISTS public.harvest_plan_status CASCADE;
DROP TYPE IF EXISTS public.demand_status CASCADE;
DROP TYPE IF EXISTS public.deal_status CASCADE;
DROP TYPE IF EXISTS public.data_status CASCADE;
DROP TYPE IF EXISTS public.crew_type CASCADE;
DROP TYPE IF EXISTS public.crew_task CASCADE;
DROP TYPE IF EXISTS public.cost_component_type CASCADE;
DROP TYPE IF EXISTS public.contact_channel CASCADE;
DROP TYPE IF EXISTS public.booking_status CASCADE;
DROP TYPE IF EXISTS public.app_role CASCADE;

-- ============================================================================
-- 1. ENUM TYPES (29 Enums per Data Dictionary)
-- ============================================================================
CREATE TYPE public.app_role AS ENUM ('buyer', 'farmer', 'crew_leader', 'transport_provider', 'admin', 'super_admin');
CREATE TYPE public.booking_status AS ENUM ('requested', 'accepted', 'declined', 'expired', 'completed', 'cancelled');
CREATE TYPE public.contact_channel AS ENUM ('line', 'phone', 'in_person', 'other');
CREATE TYPE public.cost_component_type AS ENUM ('farm_price', 'harvest', 'grading', 'packing_labor', 'ice', 'packaging', 'transport', 'other');
CREATE TYPE public.crew_task AS ENUM ('harvest', 'sorting', 'packing');
CREATE TYPE public.crew_type AS ENUM ('farm_staff', 'hired_team');
CREATE TYPE public.data_status AS ENUM ('verified', 'estimated', 'user_input', 'missing');
CREATE TYPE public.deal_status AS ENUM ('pending_response', 'quotation_sent', 'negotiating', 'confirmed', 'preparing_harvest', 'preparing_shipment', 'shipping', 'delivered', 'completed', 'cancelled');
CREATE TYPE public.demand_status AS ENUM ('open', 'matched', 'closed', 'expired');
CREATE TYPE public.harvest_plan_status AS ENUM ('planned', 'listed', 'harvesting', 'harvested', 'cancelled');
CREATE TYPE public.listing_kind AS ENUM ('pre_harvest', 'ready_stock');
CREATE TYPE public.match_status AS ENUM ('suggested', 'viewed', 'rfq_sent', 'dismissed');
CREATE TYPE public.notification_channel AS ENUM ('in_app', 'line_link', 'email');
CREATE TYPE public.payment_status AS ENUM ('submitted', 'verified', 'rejected');
CREATE TYPE public.plan_audience AS ENUM ('buyer', 'farmer');
CREATE TYPE public.price_kind AS ENUM ('market_reference', 'listing', 'quoted', 'closed');
CREATE TYPE public.product_status AS ENUM ('draft', 'pending_approval', 'published', 'reserved', 'sold_out', 'expired', 'rejected');
CREATE TYPE public.provider_type AS ENUM ('cold_truck', 'parcel', 'farm_own', 'buyer_pickup');
CREATE TYPE public.qc_stage AS ENUM ('sorting', 'receiving');
CREATE TYPE public.quote_status AS ENUM ('sent', 'accepted', 'rejected', 'expired', 'withdrawn');
CREATE TYPE public.rate_type AS ENUM ('daily_per_person', 'per_round', 'per_kg');
CREATE TYPE public.review_status AS ENUM ('published', 'hidden', 'under_review');
CREATE TYPE public.reviewee_type AS ENUM ('farm', 'buyer', 'crew', 'transport_provider');
CREATE TYPE public.rfq_status AS ENUM ('submitted', 'quoted', 'declined', 'expired', 'cancelled', 'converted');
CREATE TYPE public.shipment_status AS ENUM ('planned', 'picked_up', 'in_transit', 'delivered', 'failed', 'cancelled');
CREATE TYPE public.shipping_mode AS ENUM ('farm_own', 'partner_truck', 'parcel', 'buyer_pickup');
CREATE TYPE public.size_unit AS ENUM ('pieces_per_kg', 'grams_per_piece');
CREATE TYPE public.subscription_status AS ENUM ('pending_payment', 'active', 'expired', 'cancelled');
CREATE TYPE public.verification_status AS ENUM ('pending', 'verified', 'rejected', 'suspended');

-- ============================================================================
-- 2. TABLES (46 Tables per Data Dictionary)
-- ============================================================================
-- 1. locations (ผู้ใช้ ฟาร์ม สถานที่: จังหวัด/อำเภอ/ตำบล และพื้นที่ให้บริการ)
CREATE TABLE public.locations (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  parent_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  level smallint NOT NULL,
  code text NOT NULL,
  name_th text NOT NULL,
  name_en text,
  region text,
  is_service_area boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 2. users (ผู้ใช้ ฟาร์ม สถานที่: โปรไฟล์ผู้ใช้ (id = Supabase Auth))
CREATE TABLE public.users (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  display_name text NOT NULL,
  email citext,
  phone text,
  line_id text,
  province_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  pdpa_consent_at timestamp with time zone,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 3. user_roles (ผู้ใช้ ฟาร์ม สถานที่: บทบาทของผู้ใช้ 6 แบบ)
CREATE TABLE public.user_roles (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  granted_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 4. farms (ผู้ใช้ ฟาร์ม สถานที่: ข้อมูลฟาร์ม + ป้าย Verified)
CREATE TABLE public.farms (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  farm_name text NOT NULL,
  owner_name text NOT NULL,
  phone text,
  line_id text,
  address text,
  province_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  district_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  subdistrict_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  district text,
  province text,
  latitude numeric,
  longitude numeric,
  farm_type text,
  number_of_ponds integer,
  capacity_kg_per_cycle numeric,
  monthly_capacity_kg numeric NOT NULL DEFAULT 0,
  completed_deals_count integer NOT NULL DEFAULT 0,
  cold_chain_type text NOT NULL DEFAULT 'chilled' CHECK (cold_chain_type IN ('chilled', 'frozen')),
  verification_status public.verification_status NOT NULL DEFAULT 'pending'::verification_status,
  verified_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at timestamp with time zone,
  rejection_reason text,
  rating_avg numeric,
  rating_count integer NOT NULL DEFAULT 0,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 5. farm_verifications (ผู้ใช้ ฟาร์ม สถานที่: เลข จสค. / APD (ส่วนตัว))
CREATE TABLE public.farm_verifications (
  farm_id uuid NOT NULL PRIMARY KEY REFERENCES public.farms(id) ON DELETE CASCADE,
  registration_no text,
  sample_apd_no text,
  id_document_checked boolean NOT NULL DEFAULT false,
  admin_notes text,
  submitted_at timestamp with time zone NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamp with time zone
);

-- 6. farm_ponds (ผู้ใช้ ฟาร์ม สถานที่: บ่อเลี้ยง)
CREATE TABLE public.farm_ponds (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  name text NOT NULL,
  area_rai numeric,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 7. farm_documents (ผู้ใช้ ฟาร์ม สถานที่: เอกสารฟาร์ม (private storage))
CREATE TABLE public.farm_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  doc_type text NOT NULL,
  storage_path text NOT NULL,
  file_name text,
  mime_type text,
  size_bytes integer,
  uploaded_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  review_status public.verification_status NOT NULL DEFAULT 'pending'::verification_status,
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 8. buyer_profiles (ผู้ใช้ ฟาร์ม สถานที่: ข้อมูลธุรกิจผู้ซื้อ)
CREATE TABLE public.buyer_profiles (
  user_id uuid NOT NULL PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  business_name text NOT NULL,
  business_type text NOT NULL,
  tax_id text,
  province_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  delivery_address text,
  latitude numeric,
  longitude numeric,
  monthly_volume_kg numeric,
  rating_avg numeric,
  rating_count integer NOT NULL DEFAULT 0,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 9. notifications (ผู้ใช้ ฟาร์ม สถานที่: การแจ้งเตือน)
CREATE TABLE public.notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  link_path text,
  channel public.notification_channel NOT NULL DEFAULT 'in_app'::notification_channel,
  read_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 10. admin_logs (ผู้ใช้ ฟาร์ม สถานที่: บันทึกการกระทำของ Admin และการแก้ค่า)
CREATE TABLE public.admin_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  ip_address inet,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 11. system_settings (ผู้ใช้ ฟาร์ม สถานที่: ค่าที่ปรับได้จากหลังบ้าน)
CREATE TABLE public.system_settings (
  key text NOT NULL PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 12. shrimp_types (สินค้า แผนจับ จับคู่: ชนิดกุ้ง 4 ชนิด)
CREATE TABLE public.shrimp_types (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code text NOT NULL,
  name_th text NOT NULL,
  name_en text,
  size_unit public.size_unit NOT NULL,
  apd_applies boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order smallint NOT NULL DEFAULT 0
);

-- 13. shrimp_sizes (สินค้า แผนจับ จับคู่: ไซซ์มาตรฐาน)
CREATE TABLE public.shrimp_sizes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  shrimp_type_id uuid NOT NULL REFERENCES public.shrimp_types(id) ON DELETE CASCADE,
  label text NOT NULL,
  min_value numeric NOT NULL,
  max_value numeric NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

-- 14. harvest_plans (สินค้า แผนจับ จับคู่: แผนรอบจับ)
CREATE TABLE public.harvest_plans (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  pond_id uuid REFERENCES public.farm_ponds(id) ON DELETE SET NULL,
  shrimp_type_id uuid NOT NULL REFERENCES public.shrimp_types(id) ON DELETE CASCADE,
  expected_qty_kg numeric NOT NULL,
  size_min numeric NOT NULL,
  size_max numeric NOT NULL,
  harvest_from date NOT NULL,
  harvest_to date NOT NULL,
  actual_qty_kg numeric,
  status public.harvest_plan_status NOT NULL DEFAULT 'planned'::harvest_plan_status,
  notes text,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 15. products (สินค้า แผนจับ จับคู่: ประกาศขาย (ล่วงหน้า/พร้อมขาย))
CREATE TABLE public.products (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  harvest_plan_id uuid REFERENCES public.harvest_plans(id) ON DELETE SET NULL,
  shrimp_type_id uuid NOT NULL REFERENCES public.shrimp_types(id) ON DELETE CASCADE,
  shrimp_size_id uuid REFERENCES public.shrimp_sizes(id) ON DELETE SET NULL,
  size_min numeric NOT NULL,
  size_max numeric NOT NULL,
  listing_kind public.listing_kind NOT NULL DEFAULT 'ready_stock'::listing_kind,
  is_estimate boolean NOT NULL DEFAULT false,
  price_per_kg numeric NOT NULL,
  available_qty_kg numeric NOT NULL,
  reserved_qty_kg numeric NOT NULL DEFAULT 0,
  min_order_kg numeric NOT NULL DEFAULT 1,
  can_split boolean NOT NULL DEFAULT true,
  harvest_from date NOT NULL,
  harvest_to date NOT NULL,
  selling_until date NOT NULL,
  district text,
  province text,
  monthly_capacity_kg numeric,
  completed_deals_count integer NOT NULL DEFAULT 0,
  cold_chain_type text NOT NULL DEFAULT 'chilled' CHECK (cold_chain_type IN ('chilled', 'frozen')),
  is_promotion boolean NOT NULL DEFAULT false,
  description text,
  status public.product_status NOT NULL DEFAULT 'draft'::product_status,
  published_at timestamp with time zone,
  rejection_reason text,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 16. product_images (สินค้า แผนจับ จับคู่: รูปสินค้า)
CREATE TABLE public.product_images (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  mime_type text,
  size_bytes integer,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 17. favorites (สินค้า แผนจับ จับคู่: รายการโปรด)
CREATE TABLE public.favorites (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  farm_id uuid REFERENCES public.farms(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 18. saved_searches (สินค้า แผนจับ จับคู่: การค้นหาที่บันทึก (Pro))
CREATE TABLE public.saved_searches (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  filters jsonb NOT NULL,
  notify boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 19. buyer_demands (สินค้า แผนจับ จับคู่: ประกาศความต้องการซื้อ)
CREATE TABLE public.buyer_demands (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  buyer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  shrimp_type_id uuid NOT NULL REFERENCES public.shrimp_types(id) ON DELETE CASCADE,
  size_min numeric NOT NULL,
  size_max numeric NOT NULL,
  qty_kg numeric NOT NULL,
  needed_from date NOT NULL,
  needed_to date NOT NULL,
  delivery_province_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  delivery_address text,
  max_landed_price_per_kg numeric,
  conditions text,
  status public.demand_status NOT NULL DEFAULT 'open'::demand_status,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 20. matches (สินค้า แผนจับ จับคู่: ผลจับคู่ล็อตกับความต้องการ)
CREATE TABLE public.matches (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  demand_id uuid NOT NULL REFERENCES public.buyer_demands(id) ON DELETE CASCADE,
  score numeric NOT NULL,
  reasons jsonb NOT NULL DEFAULT '{}'::jsonb,
  est_landed_cost_per_kg numeric,
  status public.match_status NOT NULL DEFAULT 'suggested'::match_status,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 21. price_sources (ราคาและต้นทุน: แหล่งราคา)
CREATE TABLE public.price_sources (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  organization text,
  market_name text,
  url text,
  license_note text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 22. cost_reference_rates (ราคาและต้นทุน: ต้นทุนอ้างอิง / ราคากลาง)
CREATE TABLE public.cost_reference_rates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  component public.cost_component_type NOT NULL,
  item text NOT NULL,
  unit text NOT NULL,
  value_min numeric NOT NULL,
  value_max numeric NOT NULL,
  value_mid numeric,
  capacity_kg_min numeric,
  capacity_kg_max numeric,
  route_from_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  route_to_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_id uuid REFERENCES public.price_sources(id) ON DELETE SET NULL,
  data_status public.data_status NOT NULL DEFAULT 'estimated'::data_status,
  effective_date date NOT NULL DEFAULT CURRENT_DATE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 23. cost_estimates (ราคาและต้นทุน: ผลคำนวณต้นทุนถึงมือ)
CREATE TABLE public.cost_estimates (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  farm_id uuid REFERENCES public.farms(id) ON DELETE SET NULL,
  destination_text text,
  destination_province_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  origin_qty_kg numeric NOT NULL,
  delivered_qty_kg numeric,
  distance_km numeric,
  travel_hours numeric,
  total_cost numeric,
  landed_cost_per_kg numeric,
  loss_pct numeric,
  is_confirmed boolean NOT NULL DEFAULT false,
  freshness_warning boolean NOT NULL DEFAULT false,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 24. cost_components (ราคาและต้นทุน: รายการต้นทุนแต่ละส่วน + สถานะข้อมูล)
CREATE TABLE public.cost_components (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  estimate_id uuid NOT NULL REFERENCES public.cost_estimates(id) ON DELETE CASCADE,
  component public.cost_component_type NOT NULL,
  description text,
  quantity numeric,
  unit text,
  unit_rate numeric,
  amount numeric,
  data_status public.data_status NOT NULL,
  reference_rate_id uuid REFERENCES public.cost_reference_rates(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 25. rfq_requests (RFQ ดีล รีวิว: คำขอใบเสนอราคา)
CREATE TABLE public.rfq_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  buyer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  demand_id uuid REFERENCES public.buyer_demands(id) ON DELETE SET NULL,
  cost_estimate_id uuid REFERENCES public.cost_estimates(id) ON DELETE SET NULL,
  shrimp_type_id uuid NOT NULL REFERENCES public.shrimp_types(id) ON DELETE CASCADE,
  size_min numeric NOT NULL,
  size_max numeric NOT NULL,
  qty_kg numeric NOT NULL,
  needed_date date NOT NULL,
  delivery_province_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  delivery_address text,
  conditions text,
  status public.rfq_status NOT NULL DEFAULT 'submitted'::rfq_status,
  first_response_at timestamp with time zone,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 26. rfq_responses (RFQ ดีล รีวิว: ใบเสนอราคาจากฟาร์ม)
CREATE TABLE public.rfq_responses (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rfq_id uuid NOT NULL REFERENCES public.rfq_requests(id) ON DELETE CASCADE,
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  responded_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  price_per_kg numeric NOT NULL,
  qty_kg numeric NOT NULL,
  shipping_cost numeric,
  size_price_table jsonb,
  conditions text,
  valid_until date,
  status public.quote_status NOT NULL DEFAULT 'sent'::quote_status,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 27. deals (RFQ ดีล รีวิว: ดีล 10 สถานะ)
CREATE TABLE public.deals (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rfq_id uuid REFERENCES public.rfq_requests(id) ON DELETE SET NULL,
  response_id uuid REFERENCES public.rfq_responses(id) ON DELETE SET NULL,
  buyer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  shrimp_type_id uuid NOT NULL REFERENCES public.shrimp_types(id) ON DELETE CASCADE,
  qty_kg numeric NOT NULL,
  price_per_kg numeric NOT NULL,
  gmv numeric,
  cost_estimate_id uuid REFERENCES public.cost_estimates(id) ON DELETE SET NULL,
  shipping_mode public.shipping_mode,
  cold_chain_type text NOT NULL DEFAULT 'chilled' CHECK (cold_chain_type IN ('chilled', 'frozen')),
  district text,
  province text,
  agreed_at timestamp with time zone,
  harvest_date date,
  ship_date date,
  delivered_qty_kg numeric,
  final_price_per_kg numeric,
  raft_price_per_kg numeric,
  apd_no text,
  status public.deal_status NOT NULL DEFAULT 'pending_response'::deal_status,
  cancel_reason text,
  status_changed_at timestamp with time zone NOT NULL DEFAULT now(),
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 28. deal_status_history (RFQ ดีล รีวิว: Audit trail สถานะดีล)
CREATE TABLE public.deal_status_history (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  from_status public.deal_status,
  to_status public.deal_status NOT NULL,
  changed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reason text,
  changed_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 29. contact_logs (RFQ ดีล รีวิว: ผลเจรจาทาง LINE/โทร)
CREATE TABLE public.contact_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rfq_id uuid REFERENCES public.rfq_requests(id) ON DELETE SET NULL,
  deal_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  channel public.contact_channel NOT NULL,
  note text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 30. crews (คนงาน ขนส่ง QC: ทีมคนงาน)
CREATE TABLE public.crews (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  leader_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  crew_type public.crew_type NOT NULL,
  home_farm_id uuid REFERENCES public.farms(id) ON DELETE SET NULL,
  leader_phone text,
  district text,
  province text,
  headcount smallint NOT NULL,
  can_harvest boolean NOT NULL DEFAULT false,
  can_sort boolean NOT NULL DEFAULT false,
  can_pack boolean NOT NULL DEFAULT false,
  has_equipment boolean NOT NULL DEFAULT false,
  rate_type public.rate_type NOT NULL,
  rate_min numeric NOT NULL,
  rate_max numeric NOT NULL,
  rating_avg numeric,
  rating_count integer NOT NULL DEFAULT 0,
  verification_status public.verification_status NOT NULL DEFAULT 'pending'::verification_status,
  added_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 31. crew_service_areas (คนงาน ขนส่ง QC: พื้นที่รับงานของทีม)
CREATE TABLE public.crew_service_areas (
  crew_id uuid NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  PRIMARY KEY (crew_id, location_id)
);

-- 32. crew_availability (คนงาน ขนส่ง QC: วันว่างของทีม)
CREATE TABLE public.crew_availability (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  crew_id uuid NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  work_date date NOT NULL,
  is_available boolean NOT NULL DEFAULT true,
  note text
);

-- 33. crew_bookings (คนงาน ขนส่ง QC: การจองทีม)
CREATE TABLE public.crew_bookings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  crew_id uuid NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  harvest_plan_id uuid REFERENCES public.harvest_plans(id) ON DELETE SET NULL,
  deal_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  requested_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  work_date date NOT NULL,
  task public.crew_task NOT NULL,
  qty_kg numeric,
  rate_type public.rate_type NOT NULL,
  agreed_rate numeric NOT NULL,
  headcount smallint,
  status public.booking_status NOT NULL DEFAULT 'requested'::booking_status,
  respond_by timestamp with time zone NOT NULL DEFAULT (now() + '24:00:00'::interval),
  responded_at timestamp with time zone,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 34. shipping_providers (คนงาน ขนส่ง QC: ผู้ขนส่ง)
CREATE TABLE public.shipping_providers (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  provider_type public.provider_type NOT NULL,
  phone text,
  line_id text,
  vehicle_desc text,
  capacity_kg numeric,
  temp_min_c numeric,
  temp_max_c numeric,
  fuel_surcharge_rule jsonb,
  is_partner boolean NOT NULL DEFAULT false,
  verification_status public.verification_status NOT NULL DEFAULT 'pending'::verification_status,
  rating_avg numeric,
  rating_count integer NOT NULL DEFAULT 0,
  added_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 35. provider_service_areas (คนงาน ขนส่ง QC: พื้นที่ให้บริการของผู้ขนส่ง)
CREATE TABLE public.provider_service_areas (
  provider_id uuid NOT NULL REFERENCES public.shipping_providers(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  PRIMARY KEY (provider_id, location_id)
);

-- 36. shipping_quotes (คนงาน ขนส่ง QC: ใบเสนอราคาขนส่ง (ประมาณการ/จริง))
CREATE TABLE public.shipping_quotes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  provider_id uuid REFERENCES public.shipping_providers(id) ON DELETE SET NULL,
  deal_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  rfq_id uuid REFERENCES public.rfq_requests(id) ON DELETE SET NULL,
  origin_location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  destination_location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  distance_km numeric,
  est_travel_hours numeric,
  weight_kg numeric,
  transport_cost numeric NOT NULL,
  ice_cost numeric,
  packaging_cost numeric,
  temperature_requirement text DEFAULT '2-8°C'::text,
  is_estimate boolean NOT NULL DEFAULT true,
  reference_rate_id uuid REFERENCES public.cost_reference_rates(id) ON DELETE SET NULL,
  status public.quote_status NOT NULL DEFAULT 'sent'::quote_status,
  valid_until date,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 37. delivery_rounds (คนงาน ขนส่ง QC: รอบส่งรวม)
CREATE TABLE public.delivery_rounds (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  provider_id uuid REFERENCES public.shipping_providers(id) ON DELETE SET NULL,
  round_date date NOT NULL,
  origin_location_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  trip_cost numeric,
  status public.shipment_status NOT NULL DEFAULT 'planned'::shipment_status,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 38. shipments (คนงาน ขนส่ง QC: การขนส่งต่อดีล)
CREATE TABLE public.shipments (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  mode public.shipping_mode NOT NULL,
  provider_id uuid REFERENCES public.shipping_providers(id) ON DELETE SET NULL,
  quote_id uuid REFERENCES public.shipping_quotes(id) ON DELETE SET NULL,
  round_id uuid REFERENCES public.delivery_rounds(id) ON DELETE SET NULL,
  weight_kg numeric,
  cost_share numeric,
  actual_cost numeric,
  departed_at timestamp with time zone,
  arrived_at timestamp with time zone,
  temperature_log jsonb,
  status public.shipment_status NOT NULL DEFAULT 'planned'::shipment_status,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 39. qc_records (คนงาน ขนส่ง QC: ผลชั่ง/คัด/ตรวจรับ)
CREATE TABLE public.qc_records (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  stage public.qc_stage NOT NULL,
  deal_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  harvest_plan_id uuid REFERENCES public.harvest_plans(id) ON DELETE SET NULL,
  recorded_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  weight_kg numeric NOT NULL,
  size_breakdown jsonb,
  temperature_c numeric,
  quality_pass boolean,
  notes text,
  photo_paths text[] NOT NULL DEFAULT '{}'::text[],
  recorded_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 40. reviews (RFQ ดีล รีวิว: รีวิว)
CREATE TABLE public.reviews (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  deal_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reviewee_type public.reviewee_type NOT NULL,
  farm_id uuid REFERENCES public.farms(id) ON DELETE SET NULL,
  buyer_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  crew_id uuid REFERENCES public.crews(id) ON DELETE SET NULL,
  provider_id uuid REFERENCES public.shipping_providers(id) ON DELETE SET NULL,
  overall_rating smallint NOT NULL,
  product_quality smallint,
  delivery_rating smallint,
  communication_rating smallint,
  comment text,
  status public.review_status NOT NULL DEFAULT 'published'::review_status,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 41. review_reports (RFQ ดีล รีวิว: รายงานรีวิวไม่เหมาะสม)
CREATE TABLE public.review_reports (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  reported_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reason text NOT NULL,
  resolved_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  resolved_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 42. price_history (ราคาและต้นทุน: ราคา 4 ประเภท (แยกด้วย price_kind))
CREATE TABLE public.price_history (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  price_kind public.price_kind NOT NULL,
  shrimp_type_id uuid NOT NULL REFERENCES public.shrimp_types(id) ON DELETE CASCADE,
  shrimp_size_id uuid REFERENCES public.shrimp_sizes(id) ON DELETE SET NULL,
  size_label text,
  price_min numeric,
  price_max numeric,
  price_avg numeric NOT NULL,
  province_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  market_name text,
  price_date date NOT NULL,
  source_id uuid REFERENCES public.price_sources(id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  deal_id uuid REFERENCES public.deals(id) ON DELETE SET NULL,
  is_sample boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 43. subscription_plans (สมาชิก KPI: แผนสมาชิก Free/Pro)
CREATE TABLE public.subscription_plans (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  audience public.plan_audience NOT NULL,
  price_per_month numeric NOT NULL DEFAULT 0,
  first_month_price numeric,
  rfq_monthly_quota integer,
  demand_post_limit integer,
  early_access_hours integer NOT NULL DEFAULT 0,
  preharvest_visible_days integer NOT NULL DEFAULT 7,
  price_history_days integer,
  compare_farms_max integer NOT NULL DEFAULT 1,
  features jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 44. subscriptions (สมาชิก KPI: การสมัครสมาชิก)
CREATE TABLE public.subscriptions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.subscription_plans(id) ON DELETE CASCADE,
  status public.subscription_status NOT NULL DEFAULT 'pending_payment'::subscription_status,
  start_date date,
  end_date date,
  is_first_subscription boolean NOT NULL DEFAULT false,
  price_charged numeric NOT NULL,
  activated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  activated_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 45. payments_records (สมาชิก KPI: การแจ้งชำระเงินนอกระบบ)
CREATE TABLE public.payments_records (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  subscription_id uuid NOT NULL REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  amount numeric NOT NULL,
  method text NOT NULL,
  slip_path text,
  paid_at timestamp with time zone NOT NULL,
  status public.payment_status NOT NULL DEFAULT 'submitted'::payment_status,
  verified_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at timestamp with time zone,
  note text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- 46. kpi_targets (สมาชิก KPI: เป้า KPI รายเดือน/จังหวัด)
CREATE TABLE public.kpi_targets (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  kpi_code text NOT NULL,
  scope text NOT NULL,
  period_month date,
  province_id uuid REFERENCES public.locations(id) ON DELETE SET NULL,
  target_value numeric NOT NULL,
  unit text NOT NULL,
  method text NOT NULL,
  source text NOT NULL
);

-- ============================================================================
-- 3. ROW LEVEL SECURITY (Open Prototype Policies for Testing)
-- ============================================================================
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_locations" ON public.locations;
CREATE POLICY "demo_all_locations" ON public.locations FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_users" ON public.users;
CREATE POLICY "demo_all_users" ON public.users FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_user_roles" ON public.user_roles;
CREATE POLICY "demo_all_user_roles" ON public.user_roles FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.farms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_farms" ON public.farms;
CREATE POLICY "demo_all_farms" ON public.farms FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.farm_verifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_farm_verifications" ON public.farm_verifications;
CREATE POLICY "demo_all_farm_verifications" ON public.farm_verifications FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.farm_ponds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_farm_ponds" ON public.farm_ponds;
CREATE POLICY "demo_all_farm_ponds" ON public.farm_ponds FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.farm_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_farm_documents" ON public.farm_documents;
CREATE POLICY "demo_all_farm_documents" ON public.farm_documents FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.buyer_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_buyer_profiles" ON public.buyer_profiles;
CREATE POLICY "demo_all_buyer_profiles" ON public.buyer_profiles FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_notifications" ON public.notifications;
CREATE POLICY "demo_all_notifications" ON public.notifications FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_admin_logs" ON public.admin_logs;
CREATE POLICY "demo_all_admin_logs" ON public.admin_logs FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_system_settings" ON public.system_settings;
CREATE POLICY "demo_all_system_settings" ON public.system_settings FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.shrimp_types ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_shrimp_types" ON public.shrimp_types;
CREATE POLICY "demo_all_shrimp_types" ON public.shrimp_types FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.shrimp_sizes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_shrimp_sizes" ON public.shrimp_sizes;
CREATE POLICY "demo_all_shrimp_sizes" ON public.shrimp_sizes FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.harvest_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_harvest_plans" ON public.harvest_plans;
CREATE POLICY "demo_all_harvest_plans" ON public.harvest_plans FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_products" ON public.products;
CREATE POLICY "demo_all_products" ON public.products FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_product_images" ON public.product_images;
CREATE POLICY "demo_all_product_images" ON public.product_images FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_favorites" ON public.favorites;
CREATE POLICY "demo_all_favorites" ON public.favorites FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_saved_searches" ON public.saved_searches;
CREATE POLICY "demo_all_saved_searches" ON public.saved_searches FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.buyer_demands ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_buyer_demands" ON public.buyer_demands;
CREATE POLICY "demo_all_buyer_demands" ON public.buyer_demands FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_matches" ON public.matches;
CREATE POLICY "demo_all_matches" ON public.matches FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.price_sources ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_price_sources" ON public.price_sources;
CREATE POLICY "demo_all_price_sources" ON public.price_sources FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.cost_reference_rates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_cost_reference_rates" ON public.cost_reference_rates;
CREATE POLICY "demo_all_cost_reference_rates" ON public.cost_reference_rates FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.cost_estimates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_cost_estimates" ON public.cost_estimates;
CREATE POLICY "demo_all_cost_estimates" ON public.cost_estimates FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.cost_components ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_cost_components" ON public.cost_components;
CREATE POLICY "demo_all_cost_components" ON public.cost_components FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.rfq_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_rfq_requests" ON public.rfq_requests;
CREATE POLICY "demo_all_rfq_requests" ON public.rfq_requests FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.rfq_responses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_rfq_responses" ON public.rfq_responses;
CREATE POLICY "demo_all_rfq_responses" ON public.rfq_responses FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.deals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_deals" ON public.deals;
CREATE POLICY "demo_all_deals" ON public.deals FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.deal_status_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_deal_status_history" ON public.deal_status_history;
CREATE POLICY "demo_all_deal_status_history" ON public.deal_status_history FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.contact_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_contact_logs" ON public.contact_logs;
CREATE POLICY "demo_all_contact_logs" ON public.contact_logs FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.crews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_crews" ON public.crews;
CREATE POLICY "demo_all_crews" ON public.crews FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.crew_service_areas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_crew_service_areas" ON public.crew_service_areas;
CREATE POLICY "demo_all_crew_service_areas" ON public.crew_service_areas FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.crew_availability ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_crew_availability" ON public.crew_availability;
CREATE POLICY "demo_all_crew_availability" ON public.crew_availability FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.crew_bookings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_crew_bookings" ON public.crew_bookings;
CREATE POLICY "demo_all_crew_bookings" ON public.crew_bookings FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.shipping_providers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_shipping_providers" ON public.shipping_providers;
CREATE POLICY "demo_all_shipping_providers" ON public.shipping_providers FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.provider_service_areas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_provider_service_areas" ON public.provider_service_areas;
CREATE POLICY "demo_all_provider_service_areas" ON public.provider_service_areas FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.shipping_quotes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_shipping_quotes" ON public.shipping_quotes;
CREATE POLICY "demo_all_shipping_quotes" ON public.shipping_quotes FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.delivery_rounds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_delivery_rounds" ON public.delivery_rounds;
CREATE POLICY "demo_all_delivery_rounds" ON public.delivery_rounds FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_shipments" ON public.shipments;
CREATE POLICY "demo_all_shipments" ON public.shipments FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.qc_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_qc_records" ON public.qc_records;
CREATE POLICY "demo_all_qc_records" ON public.qc_records FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_reviews" ON public.reviews;
CREATE POLICY "demo_all_reviews" ON public.reviews FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.review_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_review_reports" ON public.review_reports;
CREATE POLICY "demo_all_review_reports" ON public.review_reports FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.price_history ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_price_history" ON public.price_history;
CREATE POLICY "demo_all_price_history" ON public.price_history FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_subscription_plans" ON public.subscription_plans;
CREATE POLICY "demo_all_subscription_plans" ON public.subscription_plans FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_subscriptions" ON public.subscriptions;
CREATE POLICY "demo_all_subscriptions" ON public.subscriptions FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.payments_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_payments_records" ON public.payments_records;
CREATE POLICY "demo_all_payments_records" ON public.payments_records FOR ALL USING (true) WITH CHECK (true);
ALTER TABLE public.kpi_targets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_kpi_targets" ON public.kpi_targets;
CREATE POLICY "demo_all_kpi_targets" ON public.kpi_targets FOR ALL USING (true) WITH CHECK (true);

-- ============================================================================
-- 4. SUPABASE REALTIME PUBLICATION
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'products') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'rfq_requests') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rfq_requests;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'deals') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.deals;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'crew_bookings') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.crew_bookings;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'shipping_quotes') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.shipping_quotes;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'qc_records') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.qc_records;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'price_history') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.price_history;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'notifications') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

-- ============================================================================
-- 5. SAMPLE SEED DATA (is_sample = true per BR-18, Deterministic UUIDs)
-- ============================================================================

-- 5.1 Locations (Provinces)
INSERT INTO public.locations (id, level, code, name_th, name_en, region, is_service_area) VALUES
  ('10000000-0000-4000-8000-000000000001', 1, 'chachoengsao', 'ฉะเชิงเทรา', 'Chachoengsao', 'ภาคตะวันออก', true),
  ('10000000-0000-4000-8000-000000000002', 1, 'chonburi', 'ชลบุรี', 'Chonburi', 'ภาคตะวันออก', true),
  ('10000000-0000-4000-8000-000000000003', 1, 'samut_sakhon', 'สมุทรสาคร', 'Samut Sakhon', 'ภาคกลาง', true),
  ('10000000-0000-4000-8000-000000000004', 1, 'bangkok', 'กรุงเทพมหานคร', 'Bangkok', 'ภาคกลาง', true),
  ('10000000-0000-4000-8000-000000000005', 1, 'rayong', 'ระยอง', 'Rayong', 'ภาคตะวันออก', true),
  ('10000000-0000-4000-8000-000000000006', 1, 'nakhon_pathom', 'นครปฐม', 'Nakhon Pathom', 'ภาคกลาง', true),
  ('10000000-0000-4000-8000-000000000007', 1, 'chiang_mai', 'เชียงใหม่', 'Chiang Mai', 'ภาคเหนือ', true),
  ('10000000-0000-4000-8000-000000000008', 1, 'khon_kaen', 'ขอนแก่น', 'Khon Kaen', 'ภาคอีสาน', true),
  ('10000000-0000-4000-8000-000000000009', 1, 'phuket', 'ภูเก็ต', 'Phuket', 'ภาคใต้', true);

-- 5.2 Shrimp Types & Sizes
INSERT INTO public.shrimp_types (id, code, name_th, name_en, size_unit, apd_applies, is_active, sort_order) VALUES
  ('20000000-0000-4000-8000-000000000001', 'whiteleg', 'กุ้งขาวแวนนาไม', 'Pacific White Shrimp', 'pieces_per_kg', true, true, 1),
  ('20000000-0000-4000-8000-000000000002', 'river_prawn', 'กุ้งก้ามกราม', 'Giant River Prawn', 'pieces_per_kg', false, true, 2),
  ('20000000-0000-4000-8000-000000000003', 'black_tiger', 'กุ้งกุลาดำ', 'Black Tiger Prawn', 'pieces_per_kg', true, true, 3),
  ('20000000-0000-4000-8000-000000000004', 'lobster', 'กุ้งมังกร / กุ้งใหญ่พิเศษ', 'Spiny Lobster', 'grams_per_piece', false, true, 4);

INSERT INTO public.shrimp_sizes (id, shrimp_type_id, label, min_value, max_value, sort_order, is_active) VALUES
  ('21000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '45–55 ตัว/กก.', 45, 55, 1, true),
  ('21000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '38–42 ตัว/กก.', 38, 42, 2, true),
  ('21000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', '20–25 ตัว/กก.', 20, 25, 3, true),
  ('21000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', '12–15 ตัว/กก.', 12, 15, 4, true);

-- 5.3 Users & Roles
INSERT INTO public.users (id, display_name, email, phone, line_id, province_id, is_active, pdpa_consent_at, is_sample) VALUES
  ('30000000-0000-4000-8000-000000000001', 'ฟาร์มบางปะกง อควาคัลเจอร์', 'farmer01@shrimpmarket.th', '081-456-7890', '@bangpakong_farm', '10000000-0000-4000-8000-000000000001', true, now(), true),
  ('30000000-0000-4000-8000-000000000002', 'ฟาร์มกุ้งทะเลพนัสนิคม ชลบุรี', 'farmer02@shrimpmarket.th', '089-222-3344', '@phanat_shrimp', '10000000-0000-4000-8000-000000000002', true, now(), true),
  ('30000000-0000-4000-8000-000000000003', 'ร้านอาหารริมทะเล ซีฟู้ด', 'buyerfree@shrimpmarket.th', '086-111-2233', '@rimtalay_bkk', '10000000-0000-4000-8000-000000000004', true, now(), true),
  ('30000000-0000-4000-8000-000000000004', 'บจก. ซีฟู้ดเซ็นทรัล เทรดดิ้ง', 'buyerpro@shrimpmarket.th', '082-999-8877', '@seafoodcentral_pro', '10000000-0000-4000-8000-000000000004', true, now(), true),
  ('30000000-0000-4000-8000-000000000005', 'ทีมจับกุ้งบางปะกงมืออาชีพ', 'crew01@shrimpmarket.th', '084-555-6677', '@crew_bangpakong', '10000000-0000-4000-8000-000000000001', true, now(), true),
  ('30000000-0000-4000-8000-000000000006', 'อีสเทิร์น โคลด์เชน โลจิสติกส์', 'trans01@shrimpmarket.th', '085-777-8899', '@eastern_coldchain', '10000000-0000-4000-8000-000000000002', true, now(), true),
  ('30000000-0000-4000-8000-000000000007', 'ทีมปฏิบัติการ ShrimpMarket', 'admin@shrimpmarket.th', '02-000-1122', '@shrimpmarket_oa', '10000000-0000-4000-8000-000000000004', true, now(), true),
  ('30000000-0000-4000-8000-000000000008', 'เจ้าของโครงการ ShrimpMarket (Super Admin)', 'super@shrimpmarket.th', '02-000-9999', '@shrimpmarket_owner', '10000000-0000-4000-8000-000000000004', true, now(), true);

INSERT INTO public.user_roles (user_id, role) VALUES
  ('30000000-0000-4000-8000-000000000001', 'farmer'),
  ('30000000-0000-4000-8000-000000000002', 'farmer'),
  ('30000000-0000-4000-8000-000000000003', 'buyer'),
  ('30000000-0000-4000-8000-000000000004', 'buyer'),
  ('30000000-0000-4000-8000-000000000005', 'crew_leader'),
  ('30000000-0000-4000-8000-000000000006', 'transport_provider'),
  ('30000000-0000-4000-8000-000000000007', 'admin'),
  ('30000000-0000-4000-8000-000000000008', 'super_admin');

-- 5.4 Farms, Verifications, Ponds, Buyer Profiles
INSERT INTO public.farms (id, owner_id, farm_name, owner_name, phone, line_id, province_id, district, province, farm_type, number_of_ponds, capacity_kg_per_cycle, monthly_capacity_kg, completed_deals_count, cold_chain_type, verification_status, verified_at, rating_avg, rating_count, is_sample) VALUES
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'ฟาร์มบางปะกง อควาคัลเจอร์', 'คุณสมชาย ใจดี', '081-456-7890', '@bangpakong_farm', '10000000-0000-4000-8000-000000000001', 'บางปะกง', 'ฉะเชิงเทรา', 'ระบบน้ำหมุนเวียน (GAP)', 6, 12000, 12000, 28, 'chilled', 'verified', now(), 4.8, 18, true),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'ฟาร์มกุ้งทะเลพนัสนิคม ชลบุรี', 'คุณวิภาดา ทะเลใส', '089-222-3344', '@phanat_shrimp', '10000000-0000-4000-8000-000000000002', 'พนัสนิคม', 'ชลบุรี', 'บ่อดินน้ำเค็ม', 4, 5000, 6500, 15, 'chilled', 'pending', null, 4.6, 7, true),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'ฟาร์มกุ้งแม่น้ำสมุทรสาคร (เครือข่าย)', 'คุณสมชาย ใจดี', '081-456-7890', '@bangpakong_farm', '10000000-0000-4000-8000-000000000003', 'เมืองสมุทรสาคร', 'สมุทรสาคร', 'บ่อกุ้งก้ามกราม', 3, 3500, 4200, 19, 'chilled', 'verified', now(), 4.9, 11, true);

INSERT INTO public.farm_verifications (farm_id, registration_no, sample_apd_no, id_document_checked, admin_notes) VALUES
  ('40000000-0000-4000-8000-000000000001', '7102000145892', 'APD-69-00142', true, 'ผ่านการตรวจเอกสาร จสค. 13 หลักและมาตรฐานฟาร์ม');

INSERT INTO public.farm_ponds (id, farm_id, name, area_rai) VALUES
  ('41000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'บ่อ 2 (ระบบน้ำหมุนเวียน)', 4.5),
  ('41000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'บ่อ 5 (พร้อมจับรอบเช้า)', 3.0),
  ('41000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002', 'บ่อ A1', 2.5),
  ('41000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000003', 'บ่อแม่น้ำ 3', 3.5);

INSERT INTO public.buyer_profiles (user_id, business_name, business_type, province_id, delivery_address, monthly_volume_kg, rating_avg, rating_count, is_sample) VALUES
  ('30000000-0000-4000-8000-000000000003', 'ร้านอาหารริมทะเล ซีฟู้ด', 'restaurant', '10000000-0000-4000-8000-000000000004', 'พระราม 3 กรุงเทพฯ', 1200, 4.7, 6, true),
  ('30000000-0000-4000-8000-000000000004', 'บจก. ซีฟู้ดเซ็นทรัล เทรดดิ้ง', 'wholesaler', '10000000-0000-4000-8000-000000000004', 'ตลาดไท / คลังเย็นกรุงเทพฯ', 8000, 4.9, 22, true);

-- 5.5 Harvest Plans & Products (Listings)
INSERT INTO public.harvest_plans (id, farm_id, pond_id, shrimp_type_id, expected_qty_kg, size_min, size_max, harvest_from, harvest_to, status, notes, is_sample) VALUES
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 3000, 45, 55, '2026-12-18', '2026-12-20', 'listed', 'บ่อ 2 (ระบบน้ำหมุนเวียน)', true),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '41000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 1800, 38, 42, '2026-12-12', '2026-12-13', 'listed', 'บ่อ 5 (พร้อมจับรอบเช้า)', true);

INSERT INTO public.products (id, farm_id, harvest_plan_id, shrimp_type_id, shrimp_size_id, size_min, size_max, listing_kind, is_estimate, price_per_kg, available_qty_kg, reserved_qty_kg, min_order_kg, can_split, harvest_from, harvest_to, selling_until, district, province, monthly_capacity_kg, completed_deals_count, cold_chain_type, is_promotion, description, status, published_at, is_sample) VALUES
  ('51000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001', 45, 55, 'pre_harvest', true, 150, 3000, 1500, 200, true, '2026-12-18', '2026-12-20', '2026-12-20', 'บางปะกง', 'ฉะเชิงเทรา', 12000, 28, 'chilled', true, 'กุ้งขาวแวนนาไมเลี้ยงความเค็ม 15 ppt เปลือกแข็ง เนื้อแน่น', 'published', now() - interval '4 hours', true),
  ('51000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000002', 38, 42, 'pre_harvest', true, 170, 1800, 500, 150, true, '2026-12-12', '2026-12-13', '2026-12-13', 'บางปะกง', 'ฉะเชิงเทรา', 12000, 28, 'chilled', false, 'กุ้งไซส์ใหญ่คัดพิเศษ เหมาะสำหรับโรงแรมและร้านอาหาร', 'published', now() - interval '20 hours', true),
  ('51000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002', null, '20000000-0000-4000-8000-000000000003', '21000000-0000-4000-8000-000000000003', 20, 25, 'ready_stock', false, 315, 600, 0, 100, true, '2026-12-07', '2026-12-08', '2026-12-08', 'พนัสนิคม', 'ชลบุรี', 6500, 15, 'chilled', false, 'กุ้งกุลาดำลายชัด สดพร้อมน็อกน้ำแข็งส่งทันที', 'published', now() - interval '18 hours', true),
  ('51000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000003', null, '20000000-0000-4000-8000-000000000002', '21000000-0000-4000-8000-000000000004', 12, 15, 'pre_harvest', true, 365, 900, 200, 80, true, '2026-12-11', '2026-12-12', '2026-12-12', 'เมืองสมุทรสาคร', 'สมุทรสาคร', 4200, 19, 'chilled', false, 'กุ้งก้ามกรามมันแก้วคัดไซส์ พร้อมส่งห้องเย็น', 'published', now() - interval '24 hours', true);

INSERT INTO public.product_images (product_id, storage_path, sort_order) VALUES
  ('51000000-0000-4000-8000-000000000001', 'assets/shrimp-a1.png', 0),
  ('51000000-0000-4000-8000-000000000002', 'assets/shrimp-s2.png', 0),
  ('51000000-0000-4000-8000-000000000003', 'assets/shrimp-s2.png', 0),
  ('51000000-0000-4000-8000-000000000004', 'assets/shrimp-s1.png', 0);

-- 5.6 RFQs & Deals
INSERT INTO public.rfq_requests (id, buyer_id, farm_id, product_id, shrimp_type_id, size_min, size_max, qty_kg, needed_date, delivery_province_id, status, is_sample) VALUES
  ('60000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 45, 55, 1500, '2026-12-19', '10000000-0000-4000-8000-000000000004', 'converted', true),
  ('60000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 38, 42, 500, '2026-12-12', '10000000-0000-4000-8000-000000000004', 'converted', true);

INSERT INTO public.deals (id, rfq_id, buyer_id, farm_id, product_id, shrimp_type_id, qty_kg, price_per_kg, gmv, shipping_mode, cold_chain_type, district, province, agreed_at, harvest_date, status, is_sample) VALUES
  ('61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 1500, 150, 225000, 'partner_truck', 'chilled', 'บางปะกง', 'ฉะเชิงเทรา', now(), '2026-12-19', 'confirmed', true),
  ('61000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 500, 170, 85000, 'partner_truck', 'chilled', 'บางปะกง', 'ฉะเชิงเทรา', now(), '2026-12-12', 'delivered', true);

-- 5.7 Crews & Crew Bookings
INSERT INTO public.crews (id, leader_user_id, name, crew_type, leader_phone, district, province, headcount, can_harvest, can_sort, can_pack, has_equipment, rate_type, rate_min, rate_max, rating_avg, rating_count, verification_status, is_sample) VALUES
  ('70000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000005', 'ทีมจับกุ้งบางปะกงมืออาชีพ', 'hired_team', '084-555-6677', 'บางปะกง', 'ฉะเชิงเทรา', 12, true, true, true, true, 'per_round', 5000, 7500, 4.9, 15, 'verified', true);

INSERT INTO public.crew_service_areas (crew_id, location_id) VALUES
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002');

INSERT INTO public.crew_bookings (id, crew_id, farm_id, harvest_plan_id, deal_id, requested_by, work_date, task, qty_kg, rate_type, agreed_rate, headcount, status, respond_by, is_sample) VALUES
  ('71000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '2026-12-19', 'harvest', 3000, 'per_round', 6000, 12, 'requested', now() + interval '24 hours', true);

-- 5.8 Shipping Providers & Quotes
INSERT INTO public.shipping_providers (id, user_id, name, provider_type, phone, line_id, vehicle_desc, capacity_kg, temp_min_c, temp_max_c, is_partner, verification_status, rating_avg, rating_count, is_sample) VALUES
  ('80000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000006', 'อีสเทิร์น โคลด์เชน โลจิสติกส์', 'cold_truck', '085-777-8899', '@eastern_coldchain', 'รถห้องเย็น 6 ล้อ คุมอุณหภูมิ 2–4°C', 4000, 2, 4, true, 'verified', 4.8, 19, true);

INSERT INTO public.provider_service_areas (provider_id, location_id) VALUES
  ('80000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('80000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004');

INSERT INTO public.shipping_quotes (id, provider_id, deal_id, rfq_id, origin_location_id, destination_location_id, distance_km, est_travel_hours, weight_kg, transport_cost, ice_cost, packaging_cost, temperature_requirement, is_estimate, status) VALUES
  ('81000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004', 82, 2.1, 1500, 2800, 2250, 3500, '2-4°C', false, 'accepted');

-- 5.9 Price Sources & Market Reference Price History (30, 40, 50, 60 ตัว/กก.)
INSERT INTO public.price_sources (id, name, organization, market_name, is_active) VALUES
  ('90000000-0000-4000-8000-000000000001', 'ราคากลางกรมการค้าภายใน', 'กรมการค้าภายใน กระทรวงพาณิชย์', 'ตลาดทะเลไทย สมุทรสาคร', true);

INSERT INTO public.price_history (price_kind, shrimp_type_id, size_label, price_min, price_max, price_avg, province_id, market_name, price_date, source_id, is_sample) VALUES
  ('market_reference', '20000000-0000-4000-8000-000000000001', '30 ตัว/กก.', 210, 220, 215, '10000000-0000-4000-8000-000000000003', 'ตลาดทะเลไทย สมุทรสาคร', '2026-12-07', '90000000-0000-4000-8000-000000000001', true),
  ('market_reference', '20000000-0000-4000-8000-000000000001', '40 ตัว/กก.', 170, 180, 175, '10000000-0000-4000-8000-000000000003', 'ตลาดทะเลไทย สมุทรสาคร', '2026-12-07', '90000000-0000-4000-8000-000000000001', true),
  ('market_reference', '20000000-0000-4000-8000-000000000001', '50 ตัว/กก.', 154, 162, 158, '10000000-0000-4000-8000-000000000003', 'ตลาดทะเลไทย สมุทรสาคร', '2026-12-07', '90000000-0000-4000-8000-000000000001', true),
  ('market_reference', '20000000-0000-4000-8000-000000000001', '60 ตัว/กก.', 138, 146, 142, '10000000-0000-4000-8000-000000000003', 'ตลาดทะเลไทย สมุทรสาคร', '2026-12-07', '90000000-0000-4000-8000-000000000001', true);

-- 5.10 Subscription Plans & System Settings
INSERT INTO public.subscription_plans (code, name, audience, price_per_month, first_month_price, rfq_monthly_quota, demand_post_limit, early_access_hours, preharvest_visible_days, price_history_days, compare_farms_max, is_active) VALUES
  ('buyer_free', 'Buyer Free', 'buyer', 0, 0, 3, 2, 0, 7, 30, 1, true),
  ('buyer_pro', 'Buyer Pro', 'buyer', 490, 290, null, null, 12, 30, 365, 5, true);

INSERT INTO public.system_settings (key, value, description) VALUES
  ('crew_response_timeout_hours', '24'::jsonb, 'ทีมคนงานต้องตอบรับการจองภายใน (ชั่วโมง)'),
  ('freshness_max_transit_hours', '6'::jsonb, 'ระยะเวลาขนส่งสูงสุดก่อนแจ้งเตือนความสด (ชั่วโมง)'),
  ('free_buyer_rfq_quota_per_month', '3'::jsonb, 'โควตา RFQ รายเดือนสำหรับ Buyer Free'),
  ('partner_transport_fee_per_deal', '150'::jsonb, 'ค่าประสานงานขนส่งพันธมิตร (บาท/ดีล)');


-- ============================================================================
-- 6. MARKET REFERENCE PRICES TABLE (Multi-year 2024-2026 Retail vs Wholesale MOC)
-- ============================================================================
CREATE TABLE public.market_reference_prices (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  year integer NOT NULL,
  quarter text NOT NULL,
  month text NOT NULL,
  species_id text NOT NULL,
  species_name text NOT NULL,
  size_label text NOT NULL,
  wholesale_price_thb numeric NOT NULL,
  retail_price_thb numeric NOT NULL,
  source_wholesale_url text NOT NULL DEFAULT 'https://mex.moc.go.th/page/dit/checkprice/type/W/catid/2',
  source_retail_url text NOT NULL DEFAULT 'https://mex.moc.go.th/page/dit/checkprice/type/R/catid/2',
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.market_reference_prices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "demo_all_market_reference_prices" ON public.market_reference_prices;
CREATE POLICY "demo_all_market_reference_prices" ON public.market_reference_prices FOR ALL USING (true) WITH CHECK (true);

INSERT INTO public.market_reference_prices (year, quarter, month, species_id, species_name, size_label, wholesale_price_thb, retail_price_thb) VALUES
  (2024, '2024-Q1', '2024-01', 'whiteleg', 'กุ้งขาวแวนนาไม', '30 ตัว/กก.', 205, 255),
  (2024, '2024-Q4', '2024-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '30 ตัว/กก.', 208, 258),
  (2025, '2025-Q1', '2025-01', 'whiteleg', 'กุ้งขาวแวนนาไม', '30 ตัว/กก.', 211, 261),
  (2025, '2025-Q4', '2025-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '30 ตัว/กก.', 214, 264),
  (2026, '2026-Q1', '2026-01', 'whiteleg', 'กุ้งขาวแวนนาไม', '30 ตัว/กก.', 218, 269),
  (2026, '2026-Q4', '2026-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '30 ตัว/กก.', 221, 272),
  (2024, '2024-Q4', '2024-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '40 ตัว/กก.', 173, 218),
  (2025, '2025-Q4', '2025-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '40 ตัว/กก.', 179, 224),
  (2026, '2026-Q4', '2026-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '40 ตัว/กก.', 186, 232),
  (2024, '2024-Q4', '2024-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '50 ตัว/กก.', 155, 195),
  (2025, '2025-Q4', '2025-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '50 ตัว/กก.', 161, 201),
  (2026, '2026-Q4', '2026-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '50 ตัว/กก.', 168, 209),
  (2024, '2024-Q4', '2024-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '60 ตัว/กก.', 139, 175),
  (2025, '2025-Q4', '2025-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '60 ตัว/กก.', 145, 181),
  (2026, '2026-Q4', '2026-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '60 ตัว/กก.', 152, 189),
  (2024, '2024-Q4', '2024-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '70 ตัว/กก.', 125, 158),
  (2025, '2025-Q4', '2025-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '70 ตัว/กก.', 131, 164),
  (2026, '2026-Q4', '2026-12', 'whiteleg', 'กุ้งขาวแวนนาไม', '70 ตัว/กก.', 138, 172),
  (2024, '2024-Q4', '2024-12', 'river_prawn', 'กุ้งก้ามกราม', '15–16 ตัว/กก.', 371, 436),
  (2025, '2025-Q4', '2025-12', 'river_prawn', 'กุ้งก้ามกราม', '15–16 ตัว/กก.', 383, 449),
  (2026, '2026-Q4', '2026-12', 'river_prawn', 'กุ้งก้ามกราม', '15–16 ตัว/กก.', 397, 464),
  (2024, '2024-Q4', '2024-12', 'river_prawn', 'กุ้งก้ามกราม', '20–25 ตัว/กก.', 301, 356),
  (2025, '2025-Q4', '2025-12', 'river_prawn', 'กุ้งก้ามกราม', '20–25 ตัว/กก.', 313, 369),
  (2026, '2026-Q4', '2026-12', 'river_prawn', 'กุ้งก้ามกราม', '20–25 ตัว/กก.', 327, 384),
  (2026, '2026-Q4', '2026-12', 'black_tiger', 'กุ้งกุลาดำ', '20–25 ตัว/กก.', 347, 409),
  (2026, '2026-Q4', '2026-12', 'lobster', 'กุ้งมังกร / ล็อบสเตอร์', '2–3 ตัว/กก.', 1476, 1721);
