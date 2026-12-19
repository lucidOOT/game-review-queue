import React,{useEffect,useState,lazy,Suspense} from 'react'
import {screen,useBoard,host,api,useClock,userName,pretty,status,timeText} from './data'
import {Screen,Logo,Activity,Points,Rating} from './Panel'
import './style.css'
import './screen.css'
const Admin=lazy(()=>import('./Admin'))
if(screen)document.documentElement.classList.add('cast')
function Public({b,lost}){
 const t=useClock(),[search,setSearch]=useState(''),[msg,say]=useState(''),[busy,lock]=useState(false)
 const r=b.now,c=b.commands,term=search.trim().replace(/^@/,'').toLowerCase()
 const found=x=>x.user===term||x.user==='web.'+term
 const mine=term&&b.q.findIndex(found)+1
 async function join(e){
  e.preventDefault();const f=new FormData(e.currentTarget);lock(true)
  try{const res=await api({op:'web',user:f.get('user'),game:f.get('game')});say(res.message);setSearch(f.get('user'))}catch(err){say(err.message)}finally{lock(false)}
 }
 return <div className="site">
 <header className="mast"><Logo/><div className="state"><i className={status(b,t)==='LIVE'?'greenDot':''}/>{lost?'Reconnecting':status(b,t)==='Offline'?'Chat offline':status(b,t)==='Standby'?'Waiting for LIVE':status(b,t)}</div></header>
 <main className="columns">
 <div>
 <section className="feature"><span className="tag">ROBLOX &nbsp; / &nbsp; GAME REVIEWS</span><h1>Get your game<br/><em>on stream.</em></h1>
 <p>{b.paused?'Submissions are paused. The lineup will keep updating.':'Join free in TikTok LIVE chat. Type the game name or its Roblox game link.'}</p>
 {!b.paused&&<><div className="cmd">!{c.join} <span>game name</span></div><p>Example &nbsp; <b>!{c.join} Tower Builder</b></p></>}
 <div className="facts"><span>{b.paused?'Paused':'Open'}</span><span>{b.q.length} waiting</span></div>
 </section>
 <section className="box"><h2>Find your place</h2>
 <input aria-label="TikTok or Roblox username" placeholder="@TikTok or Roblox username" value={search} onChange={e=>setSearch(e.target.value)} />
 {term&&<p role="status">{r&&found(r)?'You’re on now':mine?'You’re #'+mine+' in line':'No active entry for that name.'}</p>}
 <details><summary>Join through the website</summary><form onSubmit={join}>
 <label>Roblox username<input name="user" minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]{3,20}" required/></label>
 <label>Game name or Roblox URL<input name="game" required maxLength={400}/></label>
 <button className="primary" disabled={busy||lost||b.paused}>Join free</button><p role="status">{msg}</p></form></details></section>
 <section className="box"><h2>Chat commands</h2>
 {[[c.join+' game name','Join or correct your game'],[c.check,'Check your spot'],[c.leave,'Leave the line'],[c.rate+' 1–10','Vote or change your score'],[c.help,'Show commands']].map(([k,v])=><div className="split guide" key={k}><b>!{k}</b><span>{v}</span></div>)}
 <p>{b.auto?'Money Gun priority applies to TikTok chat entries. Gold entries go first in gift order.':'Gold entries go ahead of the regular line.'} Joining is free. Priority never changes a score or interrupts the current review.</p>
 </section>
 </div>
 <div>
 <section className="box focal"><div className="split"><span className="tag">NOW REVIEWING</span>{r&&<time>{timeText(t,r.start)}</time>}</div>
 <h2>{r?.name||'Waiting for the next game'}</h2>
 {r&&<><p>{userName(r)} · !{c.rate} 1–10</p><Rating row={r}/></>}
 </section>
 <section className="box"><div className="split"><h2>Up next</h2><span>{b.q.length} in line</span></div>
 {!b.q.length&&<p>{b.paused?'No games waiting.':'The first spot is open.'}</p>}
 {b.q.map((row,i)=><div className={'publicRow '+(found(row)?'selected':'')} key={row.id}><b>{i+1}</b><div><strong>{row.name}</strong><p>{userName(row)}</p></div>{row.priority&&<small className="star">PRIORITY</small>}<Activity row={row} t={t} b={b}/></div>)}
 <p className="hint">Green means recent chat. Gray means quiet. A question mark means there’s no chat data.</p></section>
 <section className="box"><h2>Recent reviews</h2>
 {!b.past.length&&<p>Completed games and community scores appear here.</p>}
 {b.past.map(v=><details key={v.id}><summary>{v.name} · {v.avg??'—'}/10</summary><p>{pretty(v.end)}</p><Rating row={v}/></details>)}
 </section>
 <p className="hint">Hosting this stream? <a href="/admin">Open host dashboard ↗</a></p>
 </div></main></div>
}
function ConnectedApp(){
 const {board:b,rev,lost}=useBoard()
 if(host)return <Suspense fallback={<p>Opening dashboard…</p>}><Admin rev={rev} lost={lost}/></Suspense>
 if(!b)return screen?<></>:<div className="site"><Logo/><p>{lost?'Queue unavailable. Reconnecting…':'Loading lineup…'}</p></div>
 return screen?<Screen view={screen} b={b} lost={lost}/>:<Public b={b} lost={lost}/>
}
export default function App(){
 return screen==='background'?<div className="canvas background"/>:<ConnectedApp/>
}

