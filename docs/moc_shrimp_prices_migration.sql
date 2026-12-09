-- ============================================================================
-- ShrimpMarket — ตารางราคากลางกุ้งขาวแวนนาไมจากกรมการค้าภายใน (moc_shrimp_prices)
-- ใช้เก็บราคารายวัน (40, 50, 60, 70, 80 ตัว/กก.) ทั้งค้าปลีกและค้าส่ง
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.moc_shrimp_prices (
  id BIGSERIAL PRIMARY KEY,
  price_date DATE NOT NULL,
  species_id TEXT NOT NULL DEFAULT 'whiteleg',
  species_name TEXT NOT NULL DEFAULT 'กุ้งขาวแวนนาไม',
  size_pcs_per_kg INTEGER NOT NULL CHECK (size_pcs_per_kg IN (40, 50, 60, 70, 80)),
  size_label TEXT NOT NULL,
  retail_min NUMERIC(10, 2) NOT NULL,
  retail_max NUMERIC(10, 2) NOT NULL,
  retail_avg NUMERIC(10, 2) NOT NULL,
  wholesale_min NUMERIC(10, 2) NOT NULL,
  wholesale_max NUMERIC(10, 2) NOT NULL,
  wholesale_avg NUMERIC(10, 2) NOT NULL,
  source TEXT NOT NULL DEFAULT 'mex.moc.go.th',
  is_fallback BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT moc_shrimp_prices_unique_day_size UNIQUE (price_date, species_id, size_pcs_per_kg)
);

CREATE INDEX IF NOT EXISTS idx_moc_shrimp_prices_date_size
  ON public.moc_shrimp_prices (price_date DESC, size_pcs_per_kg ASC);

-- เปิด Row Level Security (RLS) และอนุญาตให้หน้าเว็บอ่านได้แบบสาธารณะ + ฟังก์ชันอัปเดตได้
ALTER TABLE public.moc_shrimp_prices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_moc_shrimp_prices" ON public.moc_shrimp_prices;
CREATE POLICY "public_read_moc_shrimp_prices"
  ON public.moc_shrimp_prices
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "service_write_moc_shrimp_prices" ON public.moc_shrimp_prices;
CREATE POLICY "service_write_moc_shrimp_prices"
  ON public.moc_shrimp_prices
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- เปิดใช้งาน Supabase Realtime สำหรับตาราง moc_shrimp_prices
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND tablename = 'moc_shrimp_prices'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.moc_shrimp_prices;
  END IF;
END $$;

-- ============================================================================
-- ข้อมูลเริ่มต้นวันที่ 09/12/2569 (2026-12-09) ตามราคากลางกรมการค้าภายใน
-- ============================================================================
INSERT INTO public.moc_shrimp_prices (
  price_date,
  species_id,
  species_name,
  size_pcs_per_kg,
  size_label,
  retail_min,
  retail_max,
  retail_avg,
  wholesale_min,
  wholesale_max,
  wholesale_avg,
  source,
  is_fallback,
  updated_at
)
VALUES
  ('2026-12-09', 'whiteleg', 'กุ้งขาวแวนนาไม', 40, '40 ตัว/กก.', 240.00, 250.00, 245.00, 195.00, 205.00, 200.00, 'mex.moc.go.th', false, '2026-12-09T09:00:00+07:00'),
  ('2026-12-09', 'whiteleg', 'กุ้งขาวแวนนาไม', 50, '50 ตัว/กก.', 220.00, 230.00, 225.00, 175.00, 185.00, 180.00, 'mex.moc.go.th', false, '2026-12-09T09:00:00+07:00'),
  ('2026-12-09', 'whiteleg', 'กุ้งขาวแวนนาไม', 60, '60 ตัว/กก.', 200.00, 210.00, 205.00, 158.00, 166.00, 162.00, 'mex.moc.go.th', false, '2026-12-09T09:00:00+07:00'),
  ('2026-12-09', 'whiteleg', 'กุ้งขาวแวนนาไม', 70, '70 ตัว/กก.', 180.00, 190.00, 185.00, 140.00, 150.00, 145.00, 'mex.moc.go.th', false, '2026-12-09T09:00:00+07:00'),
  ('2026-12-09', 'whiteleg', 'กุ้งขาวแวนนาไม', 80, '80 ตัว/กก.', 160.00, 170.00, 165.00, 124.00, 132.00, 128.00, 'mex.moc.go.th', false, '2026-12-09T09:00:00+07:00')
ON CONFLICT (price_date, species_id, size_pcs_per_kg)
DO UPDATE SET
  retail_min = EXCLUDED.retail_min,
  retail_max = EXCLUDED.retail_max,
  retail_avg = EXCLUDED.retail_avg,
  wholesale_min = EXCLUDED.wholesale_min,
  wholesale_max = EXCLUDED.wholesale_max,
  wholesale_avg = EXCLUDED.wholesale_avg,
  source = EXCLUDED.source,
  is_fallback = EXCLUDED.is_fallback,
  updated_at = EXCLUDED.updated_at;
