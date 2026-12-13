import { NextRequest, NextResponse } from 'next/server';
import {
  createCanonicalIncident,
  findCanonicalIncident,
  readCommandCenterOverview,
} from '@/lib/commandCenterServer';
import { readSimasetOverview } from '@/lib/simasetServer';
import { readPerformanceBudgetStore } from '@/lib/performanceBudgetServer';
import { dispatchNotificationRecord } from '@/lib/integrationsServer';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ticketParam = searchParams.get('ticket')?.trim();

    if (ticketParam) {
      const incident = await findCanonicalIncident(ticketParam);
      if (!incident) {
        return NextResponse.json(
          {
            success: false,
            error: `Nomor tiket "${ticketParam}" tidak ditemukan di pangkalan data Dinas PUPR Garut.`,
          },
          { status: 404 }
        );
      }

      // Citizen-safe sanitization: mask reporter phone number for privacy
      const maskedContact = incident.reporter_phone
        ? incident.reporter_phone.replace(/(\d{4})\d+(\d{3})/, '$1****$2')
        : '-';

      const legacy = (incident.legacy_payload || {}) as Record<string, any>;

      const sanitizedTicket = {
        id: incident.id,
        ticket_number: incident.ticket_number,
        title: incident.title,
        description: incident.description,
        category: incident.category,
        status: incident.status,
        priority: incident.priority,
        department: incident.department,
        district: incident.district || legacy.kecamatan || '-',
        location_text: incident.address || legacy.lokasi || '-',
        reporter_name: incident.reporter_name,
        reporter_phone_masked: maskedContact,
        source: incident.source || 'PORTAL_PUBLIK',
        created_at: incident.created_at,
        sla_hours: legacy.sla_hours || legacy.slaHours || 72,
        target_completion_at: incident.due_at || legacy.target_completion_at || null,
        current_handler_level: legacy.current_handler_level || 'OPERATOR',
        disposition_notes: legacy.disposition_notes || null,
        assigned_upt: incident.upt_code || legacy.assigned_upt || null,
        assigned_field_team: incident.assigned_team || legacy.assigned_field_team || null,
        is_sla_breached: Boolean(legacy.is_sla_breached),
        photo_url: legacy.photo_url || legacy.fotoUrl || null,
        completion_proof: legacy.completion_proof || null,
      };

      return NextResponse.json({
        success: true,
        ticket: sanitizedTicket,
      });
    }

    // Portal general overview: aggregate stats, public assets, and public work packages
    const [overview, simasetData, budgetStore] = await Promise.all([
      readCommandCenterOverview(null),
      readSimasetOverview(null),
      readPerformanceBudgetStore(),
    ]);

    const publishableAssets = (simasetData.assets || [])
      .filter((a) => a.is_public_publishable !== false)
      .map((a) => ({
        id: a.id,
        permanent_id: a.permanent_id,
        asset_code: a.asset_code,
        name: a.name,
        category: a.subgroup || a.asset_group,
        asset_type: a.asset_type,
        bidang: a.bidang,
        district: a.district || 'Garut',
        village: a.village || '',
        condition_status: a.condition || 'GOOD',
        damage_percentage: typeof a.damage_score === 'number' ? a.damage_score : 0,
        damage_category: a.damage_level_label || 'RINGAN',
        current_valuation: a.budget_pagu_rupiah || 0,
        geo_type: a.geometry_type || 'Point',
        coordinates: a.geojson?.coordinates || [a.longitude, a.latitude],
        photo_primary_url: null,
        photo_before_url: null,
        photo_after_url: null,
        last_inspection_date: a.last_inspected_at || a.updated_at,
      }));

    const publicPackages = (budgetStore.packages || [])
      .filter((p) => p.is_public_publishable !== false)
      .map((p) => ({
        id: p.id,
        package_code: p.package_code,
        name: p.package_name,
        bidang: p.bidang,
        fiscal_year: new Date(p.start_date || '2026-01-01').getFullYear(),
        ceiling_amount: p.contract_value_rupiah,
        contract_amount: p.contract_value_rupiah,
        contractor_name: p.contractor,
        progress_physical: p.realized_physical_pct,
        progress_financial:
          p.contract_value_rupiah > 0
            ? Math.round((p.paid_financial_rupiah / p.contract_value_rupiah) * 100)
            : 0,
        status: p.status,
        district: p.district,
        location_text: `${p.district}, Garut`,
        latitude: p.latitude,
        longitude: p.longitude,
      }));

    return NextResponse.json({
      success: true,
      summary: {
        total_incidents: overview.stats.total,
        active_incidents: overview.stats.active,
        resolved_incidents: overview.stats.resolved,
        sla_compliance_rate: overview.stats.completionRatePct,
        total_public_assets: publishableAssets.length,
        total_public_packages: publicPackages.length,
      },
      assets: publishableAssets,
      packages: publicPackages,
    });
  } catch (error) {
    console.error('[public/portal GET] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Gagal memuat data portal publik.', details: String(error) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const pelapor = String(body.pelapor || '').trim();
    const nomorKontak = String(body.nomorKontak || '').trim();
    const judul = String(body.judul || '').trim();
    const deskripsi = String(body.deskripsi || '').trim();
    const kecamatan = String(body.kecamatan || '').trim();

    if (!pelapor || !nomorKontak || !judul || !deskripsi || !kecamatan) {
      return NextResponse.json(
        {
          success: false,
          error: 'Nama pelapor, nomor kontak WhatsApp, judul, rincian pengaduan, dan kecamatan wajib diisi.',
        },
        { status: 400 }
      );
    }

    const created = await createCanonicalIncident(
      {
        pelapor,
        nomorKontak,
        judul,
        deskripsi,
        pesanLaporan: deskripsi,
        bidang: body.bidang || 'BINA_MARGA',
        bidangLabel: body.bidangLabel || 'Bidang Bina Marga',
        lokasi: body.lokasi || `${kecamatan}, Kabupaten Garut`,
        kecamatan,
        kategori: body.bidangLabel || 'Infrastruktur',
        prioritas: 'NORMAL',
        source: 'PORTAL',
        buktiLampiran: body.fotoUrl ? [{ type: 'image', url: body.fotoUrl }] : undefined,
        latitude: typeof body.latitude === 'number' ? body.latitude : null,
        longitude: typeof body.longitude === 'number' ? body.longitude : null,
      },
      null
    );

    // Auto-dispatch WhatsApp acknowledgment
    try {
      await dispatchNotificationRecord(
        {
          channel: 'WHATSAPP',
          recipient: nomorKontak,
          subject: `Tanda Terima Pengaduan Dinas PUPR Garut [${created.nomorTiket}]`,
          message: `Halo Bapak/Ibu ${pelapor},\n\nTerima kasih atas kepedulian Anda terhadap infrastruktur Kabupaten Garut.\n\nPengaduan Anda telah tercatat di GPS-CC (Garut Public Service Command Center):\n- Nomor Tiket: ${created.nomorTiket}\n- Perihal: ${judul}\n- Lokasi: ${kecamatan}\n\nAnda dapat memantau perkembangan pekerjaan ini secara transparan di Portal Publik:\nhttps://pupr.garutkab.go.id/publik?ticket=${created.nomorTiket}\n\nSalam Tanggap,\nDinas PUPR Kabupaten Garut`,
          ticket_or_ref: created.nomorTiket,
        },
        {
          id: 'citizen',
          name: pelapor || 'Masyarakat Garut',
          email: 'citizen@pupr.garutkab.go.id',
          role: 'viewer',
          bidang: '',
          kecamatan: kecamatan || '',
          uptId: '',
        }
      );
    } catch (dispatchErr) {
      console.warn('[public/portal POST] Notification dispatch skipped:', dispatchErr);
    }

    return NextResponse.json({
      success: true,
      ticket_number: created.nomorTiket,
      incident_id: created.id,
      message: 'Pengaduan berhasil didaftarkan. Simpan nomor tiket untuk melacak status penanganan.',
    });
  } catch (error) {
    console.error('[public/portal POST] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Terjadi kesalahan sistem saat mendaftarkan pengaduan.' },
      { status: 500 }
    );
  }
}
