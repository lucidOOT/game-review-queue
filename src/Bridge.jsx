import React,{useState,useEffect,useRef} from 'react';
import {makeInbox,parseEvent} from './events';
import {supabase as db} from './supabase';

export async function prioritize(row){
 const r=await db.from('review_queue').update({skipped_at:new Date().toISOString()})
   .eq('id',row.id).eq('status','waiting').is('skipped_at',null).select('id').single();
 if(r.error)throw Error('Priority change not confirmed');
}

export default function Bridge({refresh}){
 const [active,setActive]=useState(false);
 const [status,setStatus]=useState('Off');
 const [gift,setGift]=useState(false);
 const [logs,setLogs]=useState([]);
 const [gifts,setGifts]=useState(()=>{try{return JSON.parse(sessionStorage.getItem('lucid.gifts'))||[]}catch{return []}});
 useEffect(()=>{try{sessionStorage.setItem('lucid.gifts',JSON.stringify(gifts))}catch{}},[gifts]);
 const enabled=useRef(false);
 useEffect(()=>{
   if(!active){setStatus('Off');return}
   let stopped=false,socket,timer,chain=Promise.resolve();
   function log(msg){if(!stopped)setLogs(old=>[msg,...old].slice(0,5))}
   const api={
     async find(name){
       const {data,error}=await db.from('review_queue').select('id,roblox_username,status,skipped_at')
         .in('status',['waiting','reviewing']).ilike('roblox_username',name.replaceAll('_','\\_')).maybeSingle();
       if(error)throw Error('Lookup failed');
       return data;
     },
     async paused(){
       const r=await db.from('queue_settings').select('paused').single();
       if(r.error)throw Error('Cannot confirm queue status');
       return r.data.paused;
     },
     async join(name){
       const r=await db.from('review_queue').insert({roblox_username:name,status:'waiting'})
         .select('id,roblox_username,status,skipped_at').single();
       if(r.error?.code==='23505')return api.find(name);
       if(r.error)throw Error('Entry declined');
       return r.data;
     },prioritize
   };
   const receive=makeInbox(sessionStorage,api,log);
   function connect(){
     if(stopped)return;
     setStatus('Connecting…');
     try{socket=new WebSocket('ws://localhost:21213/')}catch{setStatus('Browser blocked local access');return}
     socket.onopen=()=>{if(!stopped)setStatus('TikFinity connected · waiting for events')};
     socket.onmessage=({data})=>{
       if(stopped)return;
       let frame;try{frame=JSON.parse(data)}catch{return}
       if(frame.event==='streamEnd'){setStatus('Stream ended');return}
       if(!['chat','gift'].includes(frame.event))return;
       setStatus('Receiving LIVE events');
       if(frame.event==='gift'){
         const d=frame.data||{};
         const from=String(d.uniqueId||d.user?.uniqueId||'').slice(0,64);
         const label=String(d.giftName||d.gift?.name||d.extendedGiftInfo?.name||('Gift '+(d.giftId||''))).slice(0,64);
         const count=Math.max(1,Math.trunc(Number(d.repeatCount)||1));
         const group=String(d.groupId||'');
         const key=[from,label,(group&&group!=='0'?group:d.msgId)||crypto.randomUUID()].join('/');
         const time=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});
         const sender=from?'@'+from:String(d.nickname||'Unknown sender').slice(0,64);
         setGifts(old=>[{key,sender,label,count,time},...old.filter(g=>g.key!==key)].slice(0,100));
       }
       const event=parseEvent(frame);
       if(!event)return;
       if(event.type==='gift'&&!enabled.current){log('@'+event.user+' · Money Gun · automatic priority off');return}
       const allowGift=enabled.current;
       chain=chain.then(async()=>{
         if(stopped)return;
         await receive(frame,allowGift&&enabled.current);await refresh();
       }).catch(()=>log('Check connection and try again'));
     };
     socket.onclose=()=>{if(!stopped){setStatus('Open TikFinity Desktop · retrying');timer=setTimeout(connect,5000)}};
   }
   connect();
   return ()=>{stopped=true;clearTimeout(timer);socket?.close()};
 },[active,refresh]);
 return <section className="bridge">
   <div className="split"><h3>TikTok chat</h3><button onClick={()=>setActive(!active)}>{active?'Disconnect':'Connect TikFinity'}</button></div>
   <p className="signal" role="status">{status}</p>
   <section className="giftbox"><div className="split"><small>GIFTS · HOST ONLY</small>{gifts.length>0&&<button onClick={()=>setGifts([])}>Clear feed</button>}</div>
     <div className="feed" aria-live="polite" aria-relevant="additions text">
       {!gifts.length&&<p>Gift senders will appear here.</p>}
       {gifts.map(g=><div className="entry" key={g.key}><b>{g.sender}</b> · {g.label} ×{g.count} <time>{g.time}</time></div>)}
     </div>
   </section>
   <p>Connect TikFinity Desktop to your LIVE on this PC. Keep this admin tab open. Viewers type <b>!join RobloxName</b> in chat.</p>
   <label className="check"><input type="checkbox" checked={gift} onChange={e=>{enabled.current=e.target.checked;setGift(enabled.current)}}/>Automatic Money Gun priority</label>
   <p>Check TikTok’s gifting rules before enabling. The current review always finishes first. Gift first? Type !join with your Roblox username within 30 minutes in the same chat.</p>
   {logs.map((msg,i)=><div className="entry" key={i}>{msg}</div>)}
 </section>
}
