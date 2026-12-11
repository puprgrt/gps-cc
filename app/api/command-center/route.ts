import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { auth } from '@/auth';

export const dynamic = 'force-dynamic';
const allowedRoles = ['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt'];
function getDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase server credentials are not configured.');
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
async function getActor() {
  const session = await auth();
  const user = session?.user as {id?:string;name?:string;email?:string;role?:string;bidang?:string;kecamatan?:string}|undefined;
  if (!user?.id || !allowedRoles.includes(String(user.role || ''))) return null;
  return user;
}
export async function GET() {
  const user = await getActor();
  if (!user) return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
  try {
    const db = getDb();
    let q = db.from('cc_incidents').select('*').order('created_at',{ascending:false}).limit(100);
    if (user.role === 'bidang') q = q.eq('department',String(user.bidang || '').toUpperCase());
    if (user.role === 'upt') q = q.eq('district',String(user.kecamatan || ''));
    const results = await Promise.all([
      q,
      db.from('cc_infrastructure_assets').select('*').order('updated_at',{ascending:false}).limit(1000),
      db.from('cc_cctv_cameras').select('id,external_id,name,provider,stream_type,playback_url,address,district,latitude,longitude,status,last_seen_at,last_checked_at,metadata').order('name').limit(500),
      db.from('cc_server_heartbeats').select('*').order('observed_at',{ascending:false}).limit(100),
      db.from('cc_integrations').select('id,provider,integration_key,display_name,status,last_success_at,last_error,updated_at').order('display_name')
    ]);
    const failure = results.find(x => x.error);
    if (failure?.error) throw failure.error;
    const incidents = results[0].data || [];
    return NextResponse.json({success:true,data:{
      incidents,assets:results[1].data || [],cameras:results[2].data || [],
      heartbeats:results[3].data || [],integrations:results[4].data || [],
      stats:{total:incidents.length,pending:incidents.filter(x=>['PENDING','VERIFIKASI'].includes(x.status)).length,
      active:incidents.filter(x=>['DIDISPOSISIKAN','DIPROSES'].includes(x.status)).length,
      resolved:incidents.filter(x=>x.status==='SELESAI').length,critical:incidents.filter(x=>x.priority==='KRITIS').length}
    }},{headers:{'Cache-Control':'private, no-store, max-age=0'}});
  } catch (error) {
    console.error('[command-center] GET',error);
    return NextResponse.json({success:false,error:'Gagal mengambil data Command Center.'},{status:503});
  }
}
export async function POST(request:NextRequest) {
  const user = await getActor();
  if (!user) return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
  if (!['super_admin','admin','kepala_dinas','sekretaris_dinas','operator'].includes(String(user.role))) return NextResponse.json({success:false,error:'Role tidak memiliki izin membuat disposisi.'},{status:403});
  try {
    const body = await request.json();
    const incidentId = String(body.incident_id || '');
    const instruction = String(body.instruction || '').trim();
    const department = String(body.department || '').trim().toUpperCase();
    if (!incidentId || !instruction || !department) return NextResponse.json({success:false,error:'Tiket, bidang, dan arahan wajib diisi.'},{status:400});
    if (instruction.length > 5000) return NextResponse.json({success:false,error:'Arahan maksimal 5.000 karakter.'},{status:400});
    const db = getDb();
    const {data:ticket,error:ticketError} = await db.from('cc_incidents').select('id,ticket_number').eq('id',incidentId).single();
    if (ticketError || !ticket) return NextResponse.json({success:false,error:'Tiket tidak ditemukan.'},{status:404});
    const {data:assignment,error:assignmentError} = await db.from('cc_incident_assignments').insert({
      incident_id:incidentId,assigned_by:user.id,department,upt_code:body.upt_code || null,
      instruction,assigned_to:body.assigned_to || null,due_at:body.due_at || null
    }).select().single();
    if (assignmentError) throw assignmentError;
    const {error:messageError} = await db.from('cc_incident_messages').insert({
      incident_id:incidentId,sender_user_id:user.id,sender_name:user.name || user.email || 'Operator',
      sender_role:user.role || 'operator',audience:'INTERNAL',message_type:'DISPOSITION',body:instruction
    });
    if (messageError) throw messageError;
    await db.from('cc_incidents').update({department,status:'DIDISPOSISIKAN',updated_at:new Date().toISOString()}).eq('id',incidentId);
    await db.from('cc_audit_events').insert({actor_user_id:user.id,actor_name:user.name || user.email,action:'CREATE_DISPOSITION',entity_type:'incident',entity_id:incidentId,after_data:{department,instruction,assignment_id:assignment.id}});
    return NextResponse.json({success:true,data:assignment},{status:201});
  } catch(error) {
    console.error('[command-center] POST',error);
    return NextResponse.json({success:false,error:'Disposisi gagal disimpan.'},{status:503});
  }
}
