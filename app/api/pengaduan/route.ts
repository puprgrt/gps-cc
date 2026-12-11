import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { auth } from '@/auth';
import type { ComplaintTicket, ComplaintStats } from '@/domain/complaint';

export const dynamic = 'force-dynamic';
const allowedRoles = ['super_admin','admin','kepala_dinas','sekretaris_dinas','operator','bidang','upt'];
type Actor = {id?:string;name?:string;email?:string;role?:string;bidang?:string;kecamatan?:string};
function db(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new Error('Supabase service role is not configured');return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})}
async function actor():Promise<Actor|null>{const s=await auth();const u=s?.user as Actor|undefined;return u?.id&&allowedRoles.includes(String(u.role||''))?u:null}
function toLegacy(row:Record<string,unknown>):ComplaintTicket {
 const p=(row.legacy_payload&&typeof row.legacy_payload==='object'?row.legacy_payload:{}) as Record<string,unknown>;
 const status=['PENDING','DIPROSES','SELESAI','DITOLAK'].includes(p.status)?p.status:
  row.status==='SELESAI'?'SELESAI':row.status==='DITOLAK'?'DITOLAK':row.status==='PENDING'||row.status==='VERIFIKASI'?'PENDING':'DIPROSES';
 return {...p,id:row.legacy_id||row.id,nomorTiket:row.ticket_number,pelapor:row.reporter_name,nomorKontak:row.reporter_phone||'',
 lokasi:row.address,kecamatan:row.district||p.kecamatan||'',judul:row.title,deskripsi:row.description,bidang:row.department,
 bidangLabel:p.bidangLabel||row.department,kategori:row.category,prioritas:row.priority,status,
 createdAt:row.created_at,updatedAt:row.updated_at,source:row.source||p.source||'MANUAL'} as ComplaintTicket;
}
export async function GET(req:NextRequest){
 const user=await actor();if(!user)return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
 try{
  const params=new URL(req.url).searchParams,status=params.get('status'),bidang=params.get('bidang'),prioritas=params.get('prioritas'),search=(params.get('search')||'').toLowerCase();
  const requestedLimit=Number(params.get('limit')||1000);const limit=Number.isFinite(requestedLimit)?Math.min(Math.max(requestedLimit,1),1000):1000;
  const client=db();let query=client.from('cc_incidents').select('*').order('created_at',{ascending:false}).limit(1000);
  if(user.role==='bidang')query=query.eq('department',String(user.bidang||'').trim().toUpperCase());
  if(user.role==='upt')query=query.eq('district',String(user.kecamatan||'').trim());
  const {data,error}=await query;if(error)throw error;
  const all=(data||[]).map(row=>toLegacy(row as Record<string,unknown>));
  const stats:ComplaintStats={total:all.length,kritis:all.filter(x=>x.prioritas==='KRITIS').length,tinggi:all.filter(x=>x.prioritas==='TINGGI').length,normal:all.filter(x=>['NORMAL','RENDAH'].includes(x.prioritas)).length,pending:all.filter(x=>x.status==='PENDING').length,diproses:all.filter(x=>x.status==='DIPROSES').length,selesai:all.filter(x=>x.status==='SELESAI').length,byBidang:{}};
  all.forEach(x=>{const key=x.bidang||'UMUM';stats.byBidang[key]=(stats.byBidang[key]||0)+1});
  let filtered=all;
  if(status&&status!=='SEMUA')filtered=filtered.filter(x=>x.status.toLowerCase()===status.toLowerCase());
  if(bidang&&bidang!=='SEMUA')filtered=filtered.filter(x=>x.bidang.toUpperCase()===bidang.toUpperCase());
  if(prioritas&&prioritas!=='SEMUA')filtered=filtered.filter(x=>x.prioritas.toUpperCase()===prioritas.toUpperCase());
  if(search)filtered=filtered.filter(x=>[x.nomorTiket,x.pelapor,x.lokasi,x.judul,x.nomorKontak].some(v=>String(v||'').toLowerCase().includes(search)));
  return NextResponse.json({success:true,total:filtered.length,stats,data:filtered.slice(0,limit)},{headers:{'Cache-Control':'private, no-store, max-age=0'}});
 }catch(e){console.error('[API Pengaduan] GET',e);return NextResponse.json({success:false,error:'Gagal mengambil data pengaduan dari database.'},{status:503})}
}
export async function POST(req:NextRequest){
 try{
  const body=await req.json() as Partial<ComplaintTicket>;
  if(!body.pelapor||!body.judul||!body.lokasi)return NextResponse.json({success:false,error:'Data pelapor, judul, dan lokasi wajib diisi.'},{status:400});
  const now=new Date().toISOString();const ticket=body.nomorTiket||'TKT-'+new Date().toISOString().slice(0,10).replace(/-/g,'')+'-'+Date.now().toString().slice(-8);
  const legacyId=body.id||'tkt-'+Date.now()+'-'+Math.floor(Math.random()*1000);
  const department=String(body.bidang||'SEKRETARIAT').toUpperCase();
  const source=body.source||'MANUAL';
  const payload={...body,id:legacyId,nomorTiket:ticket,createdAt:body.createdAt||now,updatedAt:now,status:'PENDING'};
  const client=db();
  const {data,error}=await client.from('cc_incidents').insert({
   legacy_id:legacyId,legacy_payload:payload,ticket_number:ticket,reporter_name:body.pelapor,
   reporter_phone:body.nomorKontak||null,title:body.judul,description:body.deskripsi||body.pesanLaporan||body.judul,
   category:body.kategori||'Pengaduan Layanan',department,priority:['RENDAH','NORMAL','TINGGI','KRITIS'].includes(String(body.prioritas))?body.prioritas:'NORMAL',
   status:'PENDING',address:body.lokasi,district:body.kecamatan||null,source,created_at:body.createdAt||now,updated_at:now
  }).select('*').single();
  if(error)throw error;
  const result=toLegacy(data as Record<string,unknown>);
  return NextResponse.json({success:true,message:'Tiket pengaduan berhasil didaftarkan.',data:result},{status:201});
 }catch(e){console.error('[API Pengaduan] POST',e);return NextResponse.json({success:false,error:'Tiket gagal disimpan ke database.'},{status:503})}
}
