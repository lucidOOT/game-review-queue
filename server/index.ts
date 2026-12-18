import {initial,apply,adminView,board,handle} from './engine.js'
const root=Deno.env.get('SUPABASE_URL')!
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const cors={'Access-Control-Allow-Origin':'https://lucidqueue.netlify.app','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const output=(value:unknown,status=200)=>Response.json(value,{headers:cors,status})
async function sha(s:string){
 const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('')
}
async function db(path:string,data?:object){
 const r=await fetch(root+'/rest/v1/'+path,{method:data?'POST':'GET',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined})
 if(!r.ok)throw Error('Database unavailable')
 return await r.json()
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors})
 if(req.method!=='POST')return output({error:'POST required'},405)
 try{
 const raw=await req.text()
 if(raw.length>90000)return output({error:'Payload too large'},413)
 let a;try{a=JSON.parse(raw)}catch{return output({error:'Invalid JSON'},400)}
 if(!a?.op)return output({error:'Invalid request'},400)
 const bridge=a.op==='events',web=a.op==='web'
 let uid='',digest='',ip=''
 if(bridge){
  const token=req.headers.get('x-lucid-bridge')||''
  if(!/^[0-9a-fA-F]{64}$/.test(token))return output({error:'Unauthorized'},401)
  digest=await sha(token)
  if(!Array.isArray(a.events)||a.events.length>100||a.events.some((e:any)=>!e||typeof e!=='object'))return output({error:'Invalid batch'},400)
 }else if(web){
  ip=await sha(service.slice(-20)+(req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown'))
  const name=handle(a.user)
  if(!/^[a-z0-9_]{3,20}$/.test(name))return output({error:'Use your Roblox username'},400)
  a={op:'web',user:'web.'+name,game:a.game||name}
 }else{
  const auth=req.headers.get('authorization')
  if(!auth?.startsWith('Bearer '))return output({error:'Sign in to the dashboard'},401)
  const user=await fetch(root+'/auth/v1/user',{headers:{apikey:service,Authorization:auth}})
  if(!user.ok)return output({error:'Sign in again'},401)
  uid=(await user.json()).id
 }
 for(let retry=0;retry<8;retry++){
  const [row]=await db('lucid_engine?select=*&id=eq.true')
  if((bridge&&digest!==row.bridge_digest)||(!bridge&&!web&&(!uid||uid!==row.owner_id)))return output({error:'Access denied'},403)
  const s=row.state.config?row.state:initial()
  if(a.op==='read')return output({rev:row.rev,state:adminView(s)})
  if(a.op==='archive'){
   const kind=a.kind==='gift'?'gift':'review'
   const offset=Math.min(1e6,Math.max(0,Math.floor(Number(a.offset)||0)))
   return output(await db('lucid_journal?select=detail&kind=eq.'+kind+'&order=id.desc&limit=50&offset='+offset))
  }
  const time=Date.now()
  if(web){
   const k='ip:'+ip
   if(time-(s.limits[k]||0)<30000)return output({error:'Wait 30 seconds before submitting again'},429)
   if(s.q.filter((x:any)=>x.source==='web'&&time-x.at<60000).length>=20)return output({error:'Website submissions busy. Use LIVE chat.'},429)
   s.limits[k]=time
  }else if(!bridge){
   if(!/^[\w-]{8,80}$/.test(a.requestId||''))return output({error:'Missing action identifier'},400)
   if(s.seen['action:'+a.requestId])return output({rev:row.rev,state:adminView(s)})
   s.seen['action:'+a.requestId]=time
   if(['undo','clear'].includes(a.op)&&a.expected!==row.rev)return output({error:'Queue changed. Please check again.'},409)
  }
  const records:any[]=[]
  let message
  try{message=apply(s,a,{time,journal:records})}catch(err){return output({error:err instanceof Error?err.message:'Could not process'},400)}
  const ok=await db('rpc/lucid_commit',{expected:row.rev,next_state:s,next_board:board(s),records})
  if(ok)return output(bridge||web?{ok:true,message}:{rev:row.rev+1,state:adminView(s)})
  await new Promise(r=>setTimeout(r,30+Math.random()*100))
 }
 return output({error:'Queue busy, retry shortly'},409)
 }catch{return output({error:'Service unavailable'},503)}
})

