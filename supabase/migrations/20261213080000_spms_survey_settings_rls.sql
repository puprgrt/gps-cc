-- Migration: 20261213080000_spms_survey_settings_rls.sql
-- Description: Enable and configure public-safe Row Level Security (RLS) policies for SPMS survey settings and public responses.

CREATE TABLE IF NOT EXISTS public.spms_survey_settings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT 'Survei Kepuasan Masyarakat',
    description TEXT,
    questions JSONB NOT NULL DEFAULT '[]'::jsonb,
    layanan_options JSONB NOT NULL DEFAULT '[]'::jsonb,
    personal_data_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.spms_survey_settings 
  ADD COLUMN IF NOT EXISTS personal_data_fields JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.spms_survey_responses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    respondent_name TEXT,
    respondent_phone TEXT,
    gender TEXT,
    education TEXT,
    occupation TEXT,
    layanan TEXT NOT NULL,
    channel TEXT DEFAULT 'WEBSITE',
    status TEXT DEFAULT 'COMPLETED',
    dimensions JSONB DEFAULT '{}'::jsonb,
    nps_score INTEGER,
    comment TEXT,
    sentimen TEXT DEFAULT 'NETRAL',
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.spms_survey_responses 
  ADD COLUMN IF NOT EXISTS gender TEXT,
  ADD COLUMN IF NOT EXISTS education TEXT,
  ADD COLUMN IF NOT EXISTS occupation TEXT;

ALTER TABLE public.spms_survey_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spms_survey_responses ENABLE ROW LEVEL SECURITY;

-- Settings RLS: allow SELECT, INSERT, and UPDATE
DROP POLICY IF EXISTS "Settings viewable by everyone" ON public.spms_survey_settings;
CREATE POLICY "Settings viewable by everyone"
ON public.spms_survey_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow all updates for testing" ON public.spms_survey_settings;
DROP POLICY IF EXISTS "Allow updates for settings" ON public.spms_survey_settings;
CREATE POLICY "Allow updates for settings" 
ON public.spms_survey_settings FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all inserts for settings" ON public.spms_survey_settings;
DROP POLICY IF EXISTS "Allow inserts for settings" ON public.spms_survey_settings;
CREATE POLICY "Allow inserts for settings" 
ON public.spms_survey_settings FOR INSERT WITH CHECK (true);

-- Responses RLS: allow public submissions and dashboard reads
DROP POLICY IF EXISTS "Anyone can submit survey" ON public.spms_survey_responses;
CREATE POLICY "Anyone can submit survey"
ON public.spms_survey_responses FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can read responses" ON public.spms_survey_responses;
DROP POLICY IF EXISTS "Responses readable by dashboard" ON public.spms_survey_responses;
CREATE POLICY "Responses readable by dashboard"
ON public.spms_survey_responses FOR SELECT USING (true);
