import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { auth } from '@/auth';
export const dynamic='force-dynamic';
const roles=['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt'];
function db(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error('Supabase service role is not configured');return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})}
async function actor(){const s=await auth();const u=s?.user as {id?:string;name?:string;role?:string;bidang?:string;kecamatan?:string}|undefined;return u?.id&&roles.includes(String(u.role||''))?u:null}
export async function GET(_request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const user=await actor();if(!user)return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
 try {
  const {id}=await params;const client=db();
  const [ticket,messages,assignments]=await Promise.all([
   client.from('cc_incidents').select('*').eq('id',id).single(),
   client.from('cc_incident_messages').select('*').eq('incident_id',id).order('created_at'),
   client.from('cc_incident_assignments').select('*').eq('incident_id',id).order('created_at',{ascending:false})
  ]);
  if(ticket.error||!ticket.data)return NextResponse.json({success:false,error:'Tiket tidak ditemukan'},{status:404});
  if(user.role==='bidang'&&ticket.data.department!==String(user.bidang||'').toUpperCase())return NextResponse.json({success:false,error:'Forbidden'},{status:403});
  if(user.role==='upt'&&ticket.data.district!==String(user.kecamatan||''))return NextResponse.json({success:false,error:'Forbidden'},{status:403});
  if(messages.error||assignments.error)throw messages.error||assignments.error;
  return NextResponse.json({success:true,data:{ticket:ticket.data,messages:messages.data,assignments:assignments.data}},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){console.error('[command-center/messages GET]',e);return NextResponse.json({success:false,error:'Gagal memuat percakapan'},{status:503})}
}
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const user=await actor();if(!user)return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
 try {
  const {id}=await params;const body=await request.json();const message=String(body.message||'').trim();
  const audience=body.audience==='REPORTER'?'REPORTER':'INTERNAL';
  if(!message||message.length>5000)return NextResponse.json({success:false,error:'Pesan wajib diisi (maksimal 5.000 karakter)'},{status:400});
  const client=db();const {data:ticket,error:ticketError}=await client.from('cc_incidents').select('id,department,district').eq('id',id).single();
  if(ticketError||!ticket)return NextResponse.json({success:false,error:'Tiket tidak ditemukan'},{status:404});
  if(user.role==='bidang'&&ticket.department!==String(user.bidang||'').toUpperCase())return NextResponse.json({success:false,error:'Forbidden'},{status:403});
  if(user.role==='upt'&&ticket.district!==String(user.kecamatan||''))return NextResponse.json({success:false,error:'Forbidden'},{status:403});
  const {data,error}=await client.from('cc_incident_messages').insert({incident_id:id,sender_user_id:user.id,sender_name:user.name||'Petugas',sender_role:user.role||'operator',audience,message_type:'MESSAGE',body:message}).select().single();
  if(error)throw error;
  await client.from('cc_audit_events').insert({actor_user_id:user.id,actor_name:user.name,action:'SEND_INCIDENT_MESSAGE',entity_type:'incident',entity_id:id,after_data:{message_id:data.id,audience}});
  return NextResponse.json({success:true,data},{status:201});
 }catch(e){console.error('[command-center/messages POST]',e);return NextResponse.json({success:false,error:'Pesan gagal dikirim'},{status:503})}
}
