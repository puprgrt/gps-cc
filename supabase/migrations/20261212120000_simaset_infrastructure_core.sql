-- ============================================================================
-- SUPABASE MIGRATION: SIMASET (Sistem Manajemen Aset & Infrastruktur PUPR Garut)
-- Tables & Row Level Security (RLS) Configuration
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Master / Klasifikasi Referensi Jenis Aset SIMASET
CREATE TABLE IF NOT EXISTS cc_simaset_references (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_group VARCHAR(50) NOT NULL,
  subgroup VARCHAR(100) NOT NULL,
  asset_type_code VARCHAR(100) UNIQUE NOT NULL,
  asset_type_label VARCHAR(150) NOT NULL,
  default_bidang VARCHAR(50) NOT NULL,
  allowed_geometries TEXT[] DEFAULT '{"Point"}',
  technical_schema JSONB DEFAULT '[]'::jsonb,
  is_active BOOLEAN DEFAULT TRUE,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Master Aset Spasial & Atribut Infrastruktur PUPR
CREATE TABLE IF NOT EXISTS cc_simaset_assets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_code VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(200) NOT NULL,
  asset_group VARCHAR(50) NOT NULL,
  subgroup VARCHAR(100) NOT NULL,
  asset_type VARCHAR(100) NOT NULL,
  asset_type_label VARCHAR(150),
  description TEXT,
  owner_name VARCHAR(150) DEFAULT 'Pemerintah Kabupaten Garut',
  manager_name VARCHAR(150) DEFAULT 'Dinas PUPR Kabupaten Garut',
  bidang VARCHAR(50) NOT NULL,
  upt_code VARCHAR(50),
  operational_status VARCHAR(50) DEFAULT 'OPERATIONAL',
  built_year INT DEFAULT 0,
  funding_source VARCHAR(100) DEFAULT 'APBD Kabupaten Garut',
  register_number VARCHAR(100),
  address TEXT,
  district VARCHAR(100),
  village VARCHAR(100),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geometry_type VARCHAR(50) DEFAULT 'Point',
  geojson JSONB NOT NULL,
  length_m DOUBLE PRECISION DEFAULT 0,
  area_m2 DOUBLE PRECISION DEFAULT 0,
  condition VARCHAR(30) DEFAULT 'GOOD',
  technical_attributes JSONB DEFAULT '{}'::jsonb,
  aliases TEXT[] DEFAULT '{}',
  qr_token VARCHAR(150) UNIQUE,
  source VARCHAR(50) DEFAULT 'SIMASET_WEBGIS',
  is_uninspected BOOLEAN DEFAULT FALSE,
  last_inspected_at TIMESTAMP WITH TIME ZONE,
  last_validated_at TIMESTAMP WITH TIME ZONE,
  last_validated_by UUID,
  observed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_simaset_assets_group ON cc_simaset_assets(asset_group);
CREATE INDEX IF NOT EXISTS idx_simaset_assets_district ON cc_simaset_assets(district);
CREATE INDEX IF NOT EXISTS idx_simaset_assets_condition ON cc_simaset_assets(condition);
CREATE INDEX IF NOT EXISTS idx_simaset_assets_bidang ON cc_simaset_assets(bidang);

-- 3. Histori Perubahan Geometri Spasial
CREATE TABLE IF NOT EXISTS cc_simaset_geometry_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id UUID REFERENCES cc_simaset_assets(id) ON DELETE CASCADE,
  geometry_type VARCHAR(50) NOT NULL,
  geojson JSONB NOT NULL,
  length_m DOUBLE PRECISION DEFAULT 0,
  area_m2 DOUBLE PRECISION DEFAULT 0,
  change_reason TEXT,
  changed_by VARCHAR(100),
  changed_by_name VARCHAR(150),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Histori Inspeksi Lapangan
CREATE TABLE IF NOT EXISTS cc_simaset_inspections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id UUID REFERENCES cc_simaset_assets(id) ON DELETE CASCADE,
  inspector_name VARCHAR(150) NOT NULL,
  inspector_phone VARCHAR(50),
  overall_condition VARCHAR(30) NOT NULL,
  notes TEXT,
  recommendation TEXT,
  urgency VARCHAR(30) DEFAULT 'NORMAL',
  inspection_latitude DOUBLE PRECISION,
  inspection_longitude DOUBLE PRECISION,
  inspection_location_text TEXT,
  source_channel VARCHAR(50) DEFAULT 'MANUAL_INSPECTION',
  wa_report_id UUID,
  media_urls TEXT[] DEFAULT '{}',
  validation_status VARCHAR(30) DEFAULT 'PENDING_VALIDATION',
  inspected_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Dokumentasi Foto & Berkas Teknis Aset
CREATE TABLE IF NOT EXISTS cc_simaset_documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id UUID REFERENCES cc_simaset_assets(id) ON DELETE CASCADE,
  doc_category VARCHAR(50) DEFAULT 'FOTO_LAPANGAN',
  file_name VARCHAR(250) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  url TEXT NOT NULL,
  caption TEXT,
  wa_message_id VARCHAR(100),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. Jadwal Pemeliharaan & Perbaikan Aset
CREATE TABLE IF NOT EXISTS cc_simaset_maintenance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  asset_id UUID REFERENCES cc_simaset_assets(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(30) DEFAULT 'TERJADWAL',
  budget_rupiah NUMERIC(15, 2) DEFAULT 0,
  contractor VARCHAR(150),
  scheduled_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. Otoritas Nomor WhatsApp PIC Bidang / UPT
CREATE TABLE IF NOT EXISTS cc_asset_responsibilities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone_number VARCHAR(50) UNIQUE NOT NULL,
  officer_name VARCHAR(150) NOT NULL,
  role_label VARCHAR(50) NOT NULL,
  bidang VARCHAR(50),
  upt_code VARCHAR(50),
  can_update_condition BOOLEAN DEFAULT TRUE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 8. Antrean Laporan Kerusakan via WhatsApp Bot
CREATE TABLE IF NOT EXISTS cc_asset_wa_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  wa_message_id VARCHAR(100) UNIQUE NOT NULL,
  conversation_id VARCHAR(100),
  sender_jid VARCHAR(100),
  sender_phone VARCHAR(50) NOT NULL,
  sender_name VARCHAR(150) NOT NULL,
  is_authorized_sender BOOLEAN DEFAULT FALSE,
  authorization_source VARCHAR(100),
  raw_text TEXT NOT NULL,
  media_url TEXT,
  media_type VARCHAR(50),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  reported_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ai_extraction JSONB DEFAULT '{}'::jsonb,
  ai_confidence NUMERIC(4, 3) DEFAULT 0,
  ai_model VARCHAR(50),
  ai_latency_ms INT DEFAULT 0,
  matching_tier VARCHAR(50),
  matching_certainty VARCHAR(30) DEFAULT 'UNMATCHED',
  matching_candidates JSONB DEFAULT '[]'::jsonb,
  matched_asset_id UUID REFERENCES cc_simaset_assets(id) ON DELETE SET NULL,
  inspection_id UUID REFERENCES cc_simaset_inspections(id) ON DELETE SET NULL,
  verification_status VARCHAR(40) DEFAULT 'PENDING_VERIFICATION',
  verified_by UUID,
  verified_by_name VARCHAR(150),
  verified_at TIMESTAMP WITH TIME ZONE,
  verification_note TEXT,
  reply_sent_at TIMESTAMP WITH TIME ZONE,
  reply_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) CONFIGURATION
-- ============================================================================

ALTER TABLE cc_simaset_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE cc_simaset_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE cc_simaset_geometry_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE cc_simaset_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE cc_simaset_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE cc_simaset_maintenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE cc_asset_responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE cc_asset_wa_reports ENABLE ROW LEVEL SECURITY;

-- Kebijakan Akses Terbuka / Publik untuk Aplikasi GPS-CC (Anon & Authenticated)
CREATE POLICY "Allow public read-write for simaset references" ON cc_simaset_references FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public read-write for simaset assets" ON cc_simaset_assets FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public read-write for simaset geometry history" ON cc_simaset_geometry_history FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public read-write for simaset inspections" ON cc_simaset_inspections FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public read-write for simaset documents" ON cc_simaset_documents FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public read-write for simaset maintenance" ON cc_simaset_maintenance FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public read-write for asset responsibilities" ON cc_asset_responsibilities FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public read-write for asset wa reports" ON cc_asset_wa_reports FOR ALL USING (true) WITH CHECK (true);

-- Realtime Publication (Idempotent)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE cc_simaset_assets;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE cc_simaset_inspections;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE cc_asset_wa_reports;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN NULL;
END $$;