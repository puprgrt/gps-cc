import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { auth } from '@/auth';
import { resolveWhatsAppTarget } from '@/lib/whatsappTargetResolver';
export const dynamic='force-dynamic';
const roles=['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt'];
type User={id?:string;name?:string;email?:string;role?:string;bidang?:string;kecamatan?:string};
function db(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error('Supabase service role is not configured');return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})}
async function actor(){const s=await auth();const u=s?.user as User|undefined;return u?.id&&roles.includes(String(u.role||''))?u:null}
function legacy(row:Record<string,unknown>){const p=(row.legacy_payload&&typeof row.legacy_payload==='object'?row.legacy_payload:{}) as Record<string,unknown>;return {...p,id:row.legacy_id||row.id,nomorTiket:row.ticket_number,pelapor:row.reporter_name,nomorKontak:row.reporter_phone||'',lokasi:row.address,kecamatan:row.district||p.kecamatan||'',judul:row.title,deskripsi:row.description,bidang:row.department,kategori:row.category,prioritas:row.priority,status:row.status==='SELESAI'?'SELESAI':row.status==='DITOLAK'?'DITOLAK':row.status==='PENDING'||row.status==='VERIFIKASI'?'PENDING':'DIPROSES',createdAt:row.created_at,updatedAt:row.updated_at,source:row.source||p.source||'MANUAL'};}
async function findTicket(id:string){
 const client=db();
 let result=await client.from('cc_incidents').select('*').eq('legacy_id',id).maybeSingle();
 if(!result.data&&!result.error)result=await client.from('cc_incidents').select('*').eq('ticket_number',id).maybeSingle();
 if(!result.data&&!result.error&&/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id))result=await client.from('cc_incidents').select('*').eq('id',id).maybeSingle();
 return result;
}
export async function GET(_req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const user=await actor();if(!user)return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
 try{const {id}=await params;const {data,error}=await findTicket(id);if(error)throw error;if(!data)return NextResponse.json({success:false,error:'Tiket pengaduan tidak ditemukan.'},{status:404});
 if(user.role==='bidang'&&data.department!==String(user.bidang||'').toUpperCase())return NextResponse.json({success:false,error:'Forbidden'},{status:403});
 if(user.role==='upt'&&data.district!==String(user.kecamatan||''))return NextResponse.json({success:false,error:'Forbidden'},{status:403});
 return NextResponse.json({success:true,data:legacy(data as Record<string,unknown>)},{headers:{'Cache-Control':'private, no-store'}})
 }catch(e){console.error('[API Pengaduan] GET detail',e);return NextResponse.json({success:false,error:'Gagal mengambil detail tiket.'},{status:503})}
}
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const user=await actor();if(!user)return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
 try{
  const {id}=await params;const body=await req.json() as Record<string,unknown>;const {data:ticket,error:lookupError}=await findTicket(id);
  if(lookupError)throw lookupError;if(!ticket)return NextResponse.json({success:false,error:'Tiket pengaduan tidak ditemukan.'},{status:404});
  if(user.role==='bidang'&&ticket.department!==String(user.bidang||'').toUpperCase())return NextResponse.json({success:false,error:'Anda hanya dapat memperbarui tiket bidang Anda.'},{status:403});
  if(user.role==='upt'&&ticket.district!==String(user.kecamatan||''))return NextResponse.json({success:false,error:'Anda hanya dapat memperbarui tiket wilayah Anda.'},{status:403});
  const allowed=['PENDING','VERIFIKASI','DIDISPOSISIKAN','DIPROSES','SELESAI','DITOLAK'];
  const status=body.status?String(body.status).toUpperCase():String(ticket.status);
  if(!allowed.includes(status))return NextResponse.json({success:false,error:'Status tiket tidak valid.'},{status:400});
  const payload=(ticket.legacy_payload&&typeof ticket.legacy_payload==='object'?ticket.legacy_payload:{}) as Record<string,unknown>;
  const now=new Date().toISOString();const note=body.catatanPetugas===undefined?payload.catatanPetugas:String(body.catatanPetugas);
  const updatedPayload={...payload,status:status==='DIDISPOSISIKAN'?'DIPROSES':status==='VERIFIKASI'?'PENDING':status,catatanPetugas:note,updatedAt:now,
   ...(body.assignedOperator!==undefined?{assignedOperator:body.assignedOperator}:{}),
   ...(body.tindakLanjut?{tindakLanjut:body.tindakLanjut}:{}),
   ...(Array.isArray(body.buktiLampiran)?{buktiLampiran:[...(Array.isArray(payload.buktiLampiran)?payload.buktiLampiran:[]),...body.buktiLampiran as unknown[]]}:{})};
  const client=db();const {data:updated,error}=await client.from('cc_incidents').update({status,legacy_payload:updatedPayload,updated_at:now,resolved_at:status==='SELESAI'?now:null}).eq('id',ticket.id).select('*').single();
  if(error)throw error;
  if(note){const {error:msgError}=await client.from('cc_incident_messages').insert({incident_id:ticket.id,sender_user_id:user.id,sender_name:user.name||user.email||'Petugas',sender_role:user.role||'operator',audience:'INTERNAL',message_type:'STATUS',body:String(note)});if(msgError)throw msgError}
  await client.from('cc_audit_events').insert({actor_user_id:user.id,actor_name:user.name||user.email,action:'UPDATE_INCIDENT_STATUS',entity_type:'incident',entity_id:String(ticket.id),before_data:{status:ticket.status},after_data:{status,catatanPetugas:note}});
  if(body.notifyCitizen&&ticket.reporter_phone){
   const base=process.env.BAILEYS_API_URL;const key=process.env.BAILEYS_API_KEY;
   if(base&&key){const item=legacy(updated as Record<string,unknown>);const target=resolveWhatsAppTarget(String(payload.conversationId||ticket.reporter_phone));const to=target.resolvedPhone||target.targetJid;
    const labels:Record<string,string>={SELESAI:'SELESAI',DIPROSES:'SEDANG DIPROSES',DIDISPOSISIKAN:'DITERUSKAN KE TIM',DITOLAK:'DITOLAK',PENDING:'MENUNGGU VERIFIKASI',VERIFIKASI:'DALAM VERIFIKASI'};
    const textMessage='PURI PUPR Garut\nNomor tiket: '+String(ticket.ticket_number)+'\nStatus: '+(labels[status]||status)+'\n'+(note?'Catatan: '+String(note):'');
    try{await fetch(base.replace(/\/$/,'')+'/api/send-message',{method:'POST',headers:{'Content-Type':'application/json','x-baileys-api-key':key},body:JSON.stringify({to,text:textMessage,sender:'operator'})})}catch(sendError){console.error('[API Pengaduan] WhatsApp notification failed',sendError)}
   }
  }
  return NextResponse.json({success:true,message:'Status tiket berhasil diperbarui.',data:legacy(updated as Record<string,unknown>)});
 }catch(e){console.error('[API Pengaduan] PATCH',e);return NextResponse.json({success:false,error:'Gagal memperbarui tiket di database.'},{status:503})}
}
