import {useState,useEffect,useRef} from 'react'
import {createClient} from '@supabase/supabase-js'
export const params=new URLSearchParams(location.search)
export const screen=params.get('screen')||(params.has('stream')?'queue':'')
export const host=!screen&&(location.pathname==='/admin'||location.hash==='#admin')
const url=new URL(import.meta.env.VITE_SUPABASE_URL).origin
const key=import.meta.env.VITE_SUPABASE_ANON_KEY
export const db=createClient(url,key,host?{}:{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'lucid-display'}})
let skew=0,checked=false
export const clock=()=>Date.now()+skew
export async function api(body){
 const token=host?(await db.auth.getSession()).data.session?.access_token:''
 const r=await fetch(url+'/functions/v1/lucid-live',{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(16000)})
 const data=await r.json()
 if(!r.ok)throw Error(data.error||'Could not reach queue')
 return data
}
export function useClock(ms=1000){
 const [now,set]=useState(Date.now)
 useEffect(()=>{const i=setInterval(()=>set(Date.now()),ms);return ()=>clearInterval(i)},[ms])
 return now+skew
}
export function useBoard(){
 const [board,set]=useState(null),[lost,offline]=useState(false)
 useEffect(()=>{
  let ended=false,rev=-1,fetching=false
  const receive=r=>{if(!ended&&r?.board?.q&&r.rev>=rev){rev=r.rev;set(r);offline(false)}}
  async function sync(){
   const then=Date.now();const {data}=await db.rpc('lucid_clock').abortSignal(AbortSignal.timeout(8000))
   if(data&&Date.now()-then<8000)skew=data-(Date.now()+then)/2
   checked=true
  }
  async function refresh(){
   if(fetching||ended)return
   fetching=true
   const {data,error}=await db.from('lucid_board').select('*').eq('id',true).abortSignal(AbortSignal.timeout(10000)).single()
   fetching=false
   if(ended)return
   if(error)offline(true);else receive(data)
  }
  sync();refresh()
  const channel=db.channel('lucid-board').on('postgres_changes',{schema:'public',table:'lucid_board',event:'UPDATE'},r=>receive(r.new)).subscribe(state=>{if(state==='SUBSCRIBED')refresh()})
  const timer=setInterval(refresh,screen?12000:22000),adjust=setInterval(sync,300000)
  window.addEventListener('online',refresh);window.addEventListener('focus',refresh)
  return ()=>{ended=true;clearInterval(timer);clearInterval(adjust);db.removeChannel(channel);window.removeEventListener('online',refresh);window.removeEventListener('focus',refresh)}
 },[])
 return {board:board?.board,rev:board?.rev,lost}
}
export const userName=r=>r.source==='web'||r.user.startsWith('web.')?'Roblox · '+r.user.slice(4):'@'+r.user
export const timeText=(now,start)=>{let s=Math.max(0,Math.floor((now-start)/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
export const status=(b,t)=>!checked?'Checking':!b?.health?.connected||t-b.health.at>100000?'Offline':b.health.live?'LIVE':'Standby'
export const pretty=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})


