import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';

const RESPONSES_FILE_PATH = path.join(process.cwd(), 'server', 'data', 'spms_survey_responses.json');

function getSupabaseServerClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const key = serviceKey || anonKey;

  if (!url || !key || url.includes('placeholder.supabase.co') || key === 'placeholder_key') {
    return null;
  }
  return createClient(url, key, {
    auth: { persistSession: false }
  });
}

function appendLocalResponse(responseRecord: any) {
  try {
    const dir = path.dirname(RESPONSES_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    let list: any[] = [];
    if (fs.existsSync(RESPONSES_FILE_PATH)) {
      const content = fs.readFileSync(RESPONSES_FILE_PATH, 'utf-8');
      list = JSON.parse(content || '[]');
    }
    list.unshift(responseRecord);
    // Keep max 1000 items in local buffer
    if (list.length > 1000) list = list.slice(0, 1000);
    fs.writeFileSync(RESPONSES_FILE_PATH, JSON.stringify(list, null, 2), 'utf-8');
  } catch (err) {
    console.error('[SPMS Survey API] Error appending local survey response:', err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    if (!data || typeof data !== 'object') {
      return NextResponse.json({ success: false, error: 'Data survei tidak valid' }, { status: 400 });
    }

    if (!data.layanan) {
      return NextResponse.json({ success: false, error: 'Layanan wajib dipilih' }, { status: 400 });
    }

    // Calculate basic sentiment
    let sentimen = 'NETRAL';
    if (data.npsScore !== undefined && data.npsScore !== null) {
      if (data.npsScore >= 9) sentimen = 'POSITIF';
      else if (data.npsScore <= 6) sentimen = 'NEGATIF';
    }

    const payload = {
      id: uuidv4(),
      respondent_name: data.respondentName || 'Anonim',
      respondent_phone: data.respondentPhone || null,
      gender: data.gender || null,
      education: data.education || null,
      occupation: data.occupation || null,
      layanan: data.layanan,
      channel: 'WEBSITE',
      status: 'COMPLETED',
      dimensions: data.dimensions || {},
      nps_score: data.npsScore ?? null,
      comment: data.comment || null,
      sentimen: sentimen,
      submitted_at: new Date().toISOString()
    };

    // Always record locally
    appendLocalResponse(payload);

    // Write to Supabase using server client (bypasses RLS)
    const supabase = getSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase
        .from('spms_survey_responses')
        .insert([payload]);

      if (error) {
        console.warn('[SPMS Survey POST] Supabase insert warning (saved locally):', error.message);
        return NextResponse.json({
          success: true,
          savedLocally: true,
          supabaseWarning: error.message
        });
      }
    }

    return NextResponse.json({ success: true, id: payload.id });
  } catch (err: any) {
    console.error('[SPMS Survey POST] Exception:', err);
    return NextResponse.json({ success: false, error: err.message || 'Gagal mengirim survei' }, { status: 500 });
  }
}
