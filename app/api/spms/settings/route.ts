import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const DATA_FILE_PATH = path.join(process.cwd(), 'server', 'data', 'spms_survey_settings.json');

const DEFAULT_SETTINGS = {
  id: 'default',
  title: 'Survei Kepuasan Masyarakat',
  description: 'Partisipasi Anda sangat berarti untuk meningkatkan kualitas pelayanan publik kami. Data Anda dijamin kerahasiaannya.',
  questions: [
    { id: 'U1', label: 'Kesesuaian Persyaratan Pelayanan', isActive: true, order: 1 },
    { id: 'U2', label: 'Kemudahan Sistem & Prosedur', isActive: true, order: 2 },
    { id: 'U3', label: 'Kecepatan Waktu Pelayanan', isActive: true, order: 3 },
    { id: 'U4', label: 'Kesesuaian Biaya/Tarif', isActive: true, order: 4 },
    { id: 'U5', label: 'Kualitas Produk Layanan', isActive: true, order: 5 },
    { id: 'U6', label: 'Kompetensi/Kemampuan Petugas', isActive: true, order: 6 },
    { id: 'U7', label: 'Sikap & Perilaku Petugas', isActive: true, order: 7 },
    { id: 'U8', label: 'Kualitas Sarana & Prasarana', isActive: true, order: 8 },
    { id: 'U9', label: 'Penanganan Pengaduan & Saran', isActive: true, order: 9 }
  ],
  layananOptions: [
    { value: 'KRK', label: 'Keterangan Rencana Kabupaten (KRK)', isActive: true },
    { value: 'PKKPR', label: 'Persetujuan Kesesuaian Kegiatan Pemanfaatan Ruang (PKKPR)', isActive: true },
    { value: 'PEIL_BANJIR', label: 'Rekomendasi Peil Banjir', isActive: true },
    { value: 'IRIGASI', label: 'Rekomendasi Teknis Pemanfaatan Air Irigasi', isActive: true },
    { value: 'RUMIJA', label: 'Rekomendasi Pemanfaatan Ruang Milik Jalan (RUMIJA)', isActive: true },
    { value: 'SITEPLAN', label: 'Pengesahan Siteplan', isActive: true },
    { value: 'PBG', label: 'Persetujuan Bangunan Gedung (PBG)', isActive: true },
    { value: 'SLF', label: 'Sertifikat Laik Fungsi (SLF)', isActive: true },
    { value: 'PENGADUAN', label: 'Layanan Pengaduan Masyarakat', isActive: true },
    { value: 'INFORMASI_PUBLIK', label: 'Layanan Informasi Publik', isActive: true }
  ],
  personalDataFields: [
    { id: 'respondentName', label: 'Nama Lengkap', isActive: true, isRequired: false, fieldType: 'text' },
    { id: 'respondentPhone', label: 'Nomor WhatsApp', isActive: true, isRequired: false, fieldType: 'tel' },
    {
      id: 'gender', label: 'Jenis Kelamin', isActive: true, isRequired: false, fieldType: 'select',
      options: ['Laki-laki', 'Perempuan']
    },
    {
      id: 'education', label: 'Pendidikan Terakhir', isActive: true, isRequired: false, fieldType: 'select',
      options: ['SD/Sederajat', 'SMP/Sederajat', 'SMA/SMK/Sederajat', 'D1/D2/D3', 'S1/D4', 'S2', 'S3']
    },
    {
      id: 'occupation', label: 'Pekerjaan', isActive: true, isRequired: false, fieldType: 'select',
      options: ['PNS/TNI/Polri', 'Pegawai Swasta', 'Wiraswasta/Pengusaha', 'Pelajar/Mahasiswa', 'Petani/Nelayan', 'Ibu Rumah Tangga', 'Pensiunan', 'Lainnya']
    }
  ]
};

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

function readLocalSettings() {
  try {
    if (fs.existsSync(DATA_FILE_PATH)) {
      const content = fs.readFileSync(DATA_FILE_PATH, 'utf-8');
      return JSON.parse(content);
    }
  } catch (err) {
    console.error('[SPMS Settings API] Error reading local settings file:', err);
  }
  return null;
}

function writeLocalSettings(data: any) {
  try {
    const dir = path.dirname(DATA_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('[SPMS Settings API] Error writing local settings file:', err);
  }
}

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('spms_survey_settings')
        .select('*')
        .eq('id', 'default')
        .single();

      if (!error && data) {
        const parsed = {
          ...data,
          questions: typeof data.questions === 'string' ? JSON.parse(data.questions) : data.questions,
          layananOptions: typeof data.layanan_options === 'string' ? JSON.parse(data.layanan_options) : data.layanan_options,
          personalDataFields: typeof data.personal_data_fields === 'string' ? JSON.parse(data.personal_data_fields) : (data.personal_data_fields || []),
        };
        // Update local cache
        writeLocalSettings(parsed);
        return NextResponse.json(parsed);
      }
    }

    // Try local backup
    const local = readLocalSettings();
    if (local) {
      return NextResponse.json(local);
    }

    return NextResponse.json(DEFAULT_SETTINGS);
  } catch (err: any) {
    console.error('[SPMS Settings GET] error:', err);
    const local = readLocalSettings() || DEFAULT_SETTINGS;
    return NextResponse.json(local);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid settings body' }, { status: 400 });
    }

    const payload = {
      id: 'default',
      title: body.title || DEFAULT_SETTINGS.title,
      description: body.description || DEFAULT_SETTINGS.description,
      questions: body.questions || DEFAULT_SETTINGS.questions,
      layananOptions: body.layananOptions || DEFAULT_SETTINGS.layananOptions,
      personalDataFields: body.personalDataFields || DEFAULT_SETTINGS.personalDataFields,
      updated_at: new Date().toISOString()
    };

    // Always write to local storage first for resilience
    writeLocalSettings(payload);

    // Save to Supabase with server service role (bypassing RLS)
    const supabase = getSupabaseServerClient();
    if (supabase) {
      const dbPayload = {
        id: 'default',
        title: payload.title,
        description: payload.description,
        questions: JSON.stringify(payload.questions),
        layanan_options: JSON.stringify(payload.layananOptions),
        personal_data_fields: JSON.stringify(payload.personalDataFields),
        updated_at: payload.updated_at
      };

      const { error } = await supabase
        .from('spms_survey_settings')
        .upsert(dbPayload, { onConflict: 'id' });

      if (error) {
        console.warn('[SPMS Settings POST] Supabase upsert error (persisted to local):', error.message);
        // If Supabase throws RLS or other error, return success with warning since local save succeeded
        return NextResponse.json({
          success: true,
          persistedLocally: true,
          supabaseWarning: error.message,
          data: payload
        });
      }
    }

    return NextResponse.json({ success: true, data: payload });
  } catch (err: any) {
    console.error('[SPMS Settings POST] Exception:', err);
    return NextResponse.json({ success: false, error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
