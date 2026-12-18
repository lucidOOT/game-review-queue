import React,{useState} from 'react';
import {supabase as db,stream} from './supabase';
import Overlay from './Overlay';
import useQueue from './useQueue';
import Bridge,{prioritize} from './Bridge';
import {valid} from './events';

const nameOf=row=>row?.roblox_username;
const stored=()=>{try{return localStorage.getItem('lucid.name')||''}catch{return ''}};
export default function App(){
 const q=useQueue();
 const {admin,loading,offline,paused,waiting,current,reviewing,refresh}=q;
 const [input,setInput]=useState('');
 const [saved,setSaved]=useState(stored);
 const [busy,setBusy]=useState(false);
 const [notice,say]=useState('');
 const [limit,setLimit]=useState(30);
 const [history,setHistory]=useState(false);
 if(!db)return <main className="wrap">Queue configuration unavailable. Check the Supabase project URL and publishable key.</main>;
 if(stream)return <Overlay {...q}/>;
 const list=[...reviewing,...waiting];
 const who=(input.trim()||saved).toLowerCase();
 const match=row=>nameOf(row).toLowerCase()===who;
 const position=waiting.findIndex(match)+1;
 const onAir=reviewing.some(match);
 const blocked=busy||offline||loading;
 const state=offline?'Reconnecting':loading?'Connecting':paused?'Paused':'Open';
 async function run(fn){
   if(busy)return;
   setBusy(true);say('');
   try{const message=await fn();say(message||'')}
   catch(e){say(e.message||'Could not finish. Try again.')}
   finally{await refresh();if(admin)await q.refreshHistory();setBusy(false)}
 }
 function join(e){
   e.preventDefault();
   const name=input.trim();
   if(!valid(name))return say('Use 3–20 letters, numbers or underscores.');
   if(blocked||paused)return;
   run(async()=>{
     const {error}=await db.from('review_queue').insert({roblox_username:name,status:'waiting'});
     if(error && error.code!=='23505')throw Error(error.code==='42501'?'Submissions are paused.':'Could not join. Please try again.');
     setSaved(name);setInput('');
     try{localStorage.setItem('lucid.name',name)}catch{}
     return error?'You’re already in the lineup.':name+' joined the queue.';
   });
 }
 function login(e){
   e.preventDefault();
   const form=e.currentTarget;
   const fields=new FormData(form);
   run(async()=>{
     const {error}=await db.auth.signInWithPassword({email:fields.get('email'),password:fields.get('password')});
     if(error)throw Error('Check your email and password.');
     form.reset();
   });
 }
 async function change(row,status){
   const result=await db.from('review_queue').update({status}).eq('id',row.id).eq('status',row.status).select('id').single();
   if(result.error)throw Error('Could not confirm the change. Check the updated lineup.');
 }
 async function advance(){
   if(current)await change(current,'completed');
   if(waiting.length){await change(waiting[0],'reviewing');return 'Reviewing '+nameOf(waiting[0])}
   return 'Review complete.';
 }
 async function pause(){
   const r=await db.from('queue_settings').update({paused:!paused}).eq('id',true).select('paused').single();
   if(r.error)throw Error('Could not change submissions.');
 }
 function remove(row){
   if(!window.confirm('Remove '+nameOf(row)+' from this queue?'))return;
   run(async()=>{
     const r=await db.from('review_queue').delete().eq('id',row.id).eq('status',row.status).select('id').single();
     if(r.error)throw Error('Removal not confirmed.');
   });
 }
 return <main className={'wrap '+(admin?'host':'')}>
  <header><div className="brand"><i/>LUCID<span>QUEUE</span></div>
   <div className={'pill '+(state==='Open'?'open':'')}>● &nbsp;{state}</div></header>
  {!admin && <section className="hero">
    <div><small>ROBLOX GAME REVIEWS</small><h1>Get your game<br/><em>on stream.</em></h1>
    <p>Enter your Roblox username here or type <b>!join RobloxName</b> in LIVE chat when chat joins are on.</p></div>
    <form className="card" onSubmit={join}>
      <label htmlFor="name">Roblox username</label>
      <input id="name" placeholder="Your username" value={input} onChange={e=>{setInput(e.target.value);say('')}} autoCapitalize="none" autoComplete="off" spellCheck="false" maxLength="20" required/>
      <button className="primary" disabled={blocked||paused}>{paused?'Queue paused':busy?'Please wait…':'Join queue  →'}</button>
      {!offline && (position>0||onAir) && <div className="position" role="status">{input.trim()||saved} · {onAir?'Reviewing now':position===1?'You’re next!':'#'+position+' in line'}</div>}
    </form>
  </section>}
  {admin&&<div className="split adminTitle"><h2>Stream controls</h2><button onClick={()=>db.auth.signOut()}>Sign out</button></div>}
  {(notice||offline)&&<div className="feedback split" role="status">{offline?'Connection lost. Showing last known lineup.':notice}<button onClick={()=>offline?refresh():say('')}>{offline?'Retry':'Dismiss'}</button></div>}
  <div className="layout">
   <section className="lineup">
    <div className="now">
      <small>{current?'NOW REVIEWING':waiting.length?'FIRST IN LINE':'NOW REVIEWING'}</small>
      <h2>{loading?'Connecting…':nameOf(current)||nameOf(waiting[0])||'Waiting for games'}</h2>
      {admin&&<div className="actions">
       <button disabled={blocked||(!current&&!waiting.length)||reviewing.length>1} className="primary" onClick={()=>run(advance)}>{current?(waiting.length?'Finish & start next':'Finish review'):'Start next'}</button>
       <button disabled={blocked} onClick={()=>run(pause)}>{paused?'Resume joins':'Pause joins'}</button>
       <a href="?stream" target="_blank" rel="noreferrer">Overlay ↗</a>
      </div>}
    </div>
    <div className="split heading"><h2>Lineup</h2><span>{waiting.length} waiting</span></div>
    {list.length===0&&<p>{loading?'Loading…':offline?'Trying to reconnect…':paused?'Submissions are paused.':'The queue is clear. Grab the first spot!'}</p>}
    {list.slice(0,limit).map((row,i)=>{
      const live=row.status==='reviewing';
      return <article key={row.id} className={live?'live':match(row)?'mine':''}>
       <div className="player"><span className="number">{live?'▶':String(i-reviewing.length+1).padStart(2,'0')}</span>
       <strong>{nameOf(row)}</strong><small>{live?'NOW':row.skipped_at?'PRIORITY':match(row)?'YOU':''}</small></div>
       {admin&&<div className="actions">
         <button onClick={()=>navigator.clipboard.writeText(nameOf(row)).then(()=>say('Copied '+nameOf(row))).catch(()=>say('Copy unavailable. Select the username above.'))}>Copy name</button>
         {(!current||live)&&<button disabled={blocked} onClick={()=>run(()=>change(row,live?'completed':'reviewing'))}>{live?'Done':'Start'}</button>}
         {!live&&!row.skipped_at&&<button disabled={blocked} onClick={()=>run(()=>prioritize(row))}>Move to front</button>}
         <button className="danger" disabled={blocked} onClick={()=>remove(row)}>Remove</button>
       </div>}
      </article>
    })}
    {list.length>limit&&<button onClick={()=>setLimit(limit+30)}>Show more</button>}
    {admin&&<section className="history"><button onClick={()=>setHistory(!history)}>{history?'Hide history':'Recent history'}</button>
      {history&&(q.historyError?<p>History unavailable.</p>:q.history.length?q.history.map(row=><div className="entry" key={row.id}>{nameOf(row)} · {row.status} · entered {new Date(row.created_at).toLocaleString()}</div>):<p>No finished reviews yet.</p>)}
    </section>}
   </section>
   {admin?<Bridge refresh={refresh}/>:<aside><small>UP NEXT</small><h3>{nameOf(waiting[0])||'No one waiting'}</h3><p>{waiting.length?'Stay on the LIVE so you catch your turn.':'Your place will appear here after you join.'}</p></aside>}
  </div>
  {!admin&&<details open={location.hash==='#admin'}><summary>Admin access</summary><form onSubmit={login}>
    <label htmlFor="email">Email</label><input type="email" id="email" name="email" autoComplete="username" required/>
    <label htmlFor="pass">Password</label><input type="password" name="password" id="pass" autoComplete="current-password" required/>
    <button disabled={busy}>Sign in</button><p role="status">{notice}</p>
  </form></details>}
 </main>
}
