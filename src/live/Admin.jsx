import React,{useState,useEffect,useRef} from 'react'
import {api,db,useClock,clock,timeText,pretty,userName,status} from './data'
import {Panel,Rating,Logo,Activity,Alerts,Goal} from './Panel'
function Login(){
 const [msg,say]=useState('')
 async function submit(e){e.preventDefault();const f=new FormData(e.currentTarget);say('Signing in…')
 const {error}=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});say(error?'Check your email and password.':'')}
 return <div className="site login"><Logo/><form className="box" onSubmit={submit}><h1>Control room</h1><label>Email<input name="email" type="email" required autoComplete="username"/></label><label>Password<input type="password" name="password" autoComplete="current-password" required/></label><button className="primary">Sign in</button><p role="status">{msg}</p></form></div>
}
const kinds=['join','follow','gift','priority','command','complete']
function Settings({s,act}){
 const [c,set]=useState(()=>structuredClone(s.config)),[test,show]=useState(null),[demo,demoOn]=useState(false)
 function change(k,v){set(old=>({...old,[k]:v}))}
 useEffect(()=>{if(test){let timer=setTimeout(()=>show(null),c.duration*1000);return()=>clearTimeout(timer)}},[test])
 function tryAlert(kind){show({id:Date.now(),kind,head:'PREVIEW ONLY',body:kind==='priority'?'Priority unlocked':kind+' notification'})}
 return <div className="settings">
 <h2>Commands & overlays</h2>
 <p>Use lowercase letters or numbers. Type the command without the exclamation mark.</p>
 <div className="fields">{Object.entries(c.commands).map(([k,v])=><label key={k}>{k}<input maxLength={14} value={v} onChange={e=>change('commands',{...c.commands,[k]:e.target.value})}/></label>)}</div>
 <h3>Follower goal</h3><p>Manual baseline plus {s.followers} follows observed since setup. Adjust the baseline for unfollows or missed events.</p>
 <div className="fields">{[['base','Manual baseline'],['goal','Goal'],['activity','Recent chat (sec)'],['duration','Alert length (sec)'],['volume','Volume (%)']].map(([k,label])=><label key={k}>{label}<input type="number" min="0" value={c[k]} onChange={e=>change(k,Number(e.target.value))}/></label>)}<label>Accent<input type="color" value={c.color} onChange={e=>change('color',e.target.value)}/></label><label>Sound<select value={c.sound} onChange={e=>change('sound',e.target.value)}><option value="chime">Chime</option><option value="ping">Ping</option></select></label></div>
 <h3>Alerts</h3><p>Check to show an alert. Preview stays in this dashboard.</p>
 <div className="actions">{kinds.map(k=><div key={k}><label><input type="checkbox" checked={!c.hidden.includes(k)} onChange={e=>change('hidden',e.target.checked?c.hidden.filter(x=>x!==k):c.hidden.concat(k))}/>{k}</label><button onClick={()=>tryAlert(k)}>Preview</button></div>)}</div>
 <div className="previewAlert">{test?<Alerts b={c} preview={test}/>:<p>Alert preview</p>}</div>
 <h3>Money Gun priority</h3>
 <label><input type="checkbox" checked={!!c.moneyGun} onChange={e=>change('moneyGun',e.target.checked)}/> Automatic Money Gun priority</label>
 <p>Matches Money Gun #7168. A sender who joined in chat gets a gold position. Otherwise the alert asks them to type !{c.commands.join} game name. The current review continues. No rating is guaranteed.</p>
 <p>Confirm TikTok’s gifting rules for your account. If TikFinity reports a different Money Gun ID, verify it before adding it here.</p>
 {Object.entries(s.observed).filter(([id,name])=>id!=='7168'&&/^money\s*gun$/i.test(name)).map(([id,name])=><label key={id}><input type="checkbox" checked={c.qualifiers.some(x=>x.id===id)} onChange={e=>change('qualifiers',e.target.checked?c.qualifiers.concat({id,name}):c.qualifiers.filter(x=>x.id!==id))}/>{name} · {id}</label>)}
 <div className="actions"><button className="primary" onClick={()=>act('settings',{config:c})}>Save settings</button><button onClick={()=>demoOn(!demo)}>Preview gold banner</button></div>
 {demo&&<><p>Private preview · The live setting changes when you save.</p><div className="mini"><Panel b={{...s,auto:true}}/></div></>}
 </div>
}
function Archive({kind}){
 const [rows,set]=useState([]),[done,end]=useState(false),[msg,say]=useState('')
 async function fetchRows(){
  try{const data=await api({op:'archive',kind,offset:rows.length});set(rows.concat(data.map(x=>x.detail)));end(data.length<50)}
  catch{say('Could not retrieve archive')}
 }
 return <details><summary>All recorded {kind==='gift'?'gifts':'review actions'}</summary>
 {rows.map((v,i)=><p key={i}>{pretty(v.at)} · {kind==='gift'?'@'+v.user+' · '+v.gift+' ×'+v.count+' · '+v.action:v.review.name+' · '+v.review.status+' · '+(v.score.avg??'—')+'/10'}</p>)}
 {done?<p>End of archive</p>:<button onClick={fetchRows}>Load 50 records</button>}{msg}</details>
}
function Gift({g}){return <div className="giftRow"><div className="split"><b>@{g.user}</b><small>{pretty(g.at)}</small></div><span>{g.gift} ×{g.count}</span> · {g.action} {g.gid&&<small>#{g.gid}</small>}</div>}
function Control({s,act,busy,lost}){
 const t=useClock(),[filter,set]=useState(''),[tab,open]=useState('Queue'),[keys,enable]=useState(false)
 const r=s.now,q=s.q,first=q[0],h=s.health
 const start=()=>act(r?'next':'start',{id:first?.id})
 useEffect(()=>{if(!keys)return;function key(e){
  if(!e.altKey||e.repeat||busy||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return
  if(e.code==='KeyN'&&first)start()
  if(e.code==='KeyP')act('pause')
  if(e.code==='KeyZ'&&s.undo)act('undo')
 }window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[keys,act])
 function edit(row){const game=prompt('Game name or Roblox game URL',row.url.includes('/games/')?row.url:row.name);if(game)act('edit',{id:row.id,game})}
 function add(e){e.preventDefault();const f=e.currentTarget;act('add',Object.fromEntries(new FormData(f))).then(ok=>{if(ok)f.reset()})}
 const matches=row=>[row.user,row.name,row.display].join(' ').toLowerCase().includes(filter.toLowerCase().replace(/^@/,''))
 return <div className="consoleGrid">
 <main>
 <section className="box focal">
 <div className="split"><span className="tag">NOW REVIEWING</span><time>{r?timeText(t,r.start):'00:00'}</time></div>
 <h1>{r?.name||'Ready for the next game'}</h1>
 {r&&<><p>{userName(r)} · {r.display}</p><div className="actions"><a className="button" href={r.url} rel="noreferrer" target="_blank">{r.url.includes('/games/')?'Open Roblox game ↗':'Search Roblox ↗'}</a><button onClick={()=>edit(r)}>Edit</button><button onClick={()=>act('reset')}>Reset timer</button><button onClick={()=>act('skip')}>Skip</button></div>
 <Rating row={r}/><div className="actions"><b>My score</b>{Array.from({length:10},(_,j)=><button className={r.host===j+1?'on':''} key={j} onClick={()=>act('host',{value:j+1})}>{j+1}</button>)}</div></>}
 <div className="actions big"><button className="primary" disabled={busy||!first} onClick={start}>{r?'Finish & start next':'Start next review'}</button>{r&&<button disabled={busy} onClick={()=>act('complete')}>Complete</button>}<button onClick={()=>act('pause')}>{s.paused?'Resume joins':'Pause joins'}</button><button disabled={!s.undo} onClick={()=>act('undo')}>Undo {s.undo}</button></div>
 {first&&<p>Next · {first.name} · {userName(first)}</p>}
 </section>
 <div className="actions tabs">{['Queue','Reviews','Gifts','Settings','Overlays'].map(k=><button className={tab===k?'on':''} key={k} onClick={()=>open(k)}>{k}{k==='Queue'?' · '+q.length:''}</button>)}</div>
 <section className="box">
 {['Queue','Reviews'].includes(tab)&&<input type="search" value={filter} onChange={e=>set(e.target.value)} placeholder="Find a game or viewer" aria-label="Search queue"/>}
 {tab==='Queue'&&<>
 <details><summary>+ Add submission</summary><form onSubmit={add}><input name="user" placeholder="TikTok handle" required/><input name="game" placeholder="Game name or Roblox game link" required/><button>Add game</button></form></details>
 {q.length===0&&<p>Waiting for the first game. Type !{s.commands.join} and a game name in LIVE chat.</p>}
 {q.map((row,i)=>matches(row)&&<article key={row.id}><div className="split"><strong>{i+1}. {row.name}</strong><span>{row.priority?<b className="star">⚡ Priority</b>:null} <Activity row={row} b={s} t={t}/></span></div>
 <p>{userName(row)} · {row.display} · {pretty(row.at)}</p>
 <div className="actions"><a className="button" href={row.url} target="_blank" rel="noreferrer">{row.url.includes('/games/')?'Open game':'Find game'} ↗</a><button onClick={()=>edit(row)}>Edit</button>
 <button onClick={()=>navigator.clipboard.writeText(row.name)}>Copy</button>
 <button onClick={()=>act('priority',{id:row.id})}>{row.priority?'Revoke priority':'Move to front'}</button>
 {[-1,1].map(by=><button key={by} aria-label={by<0?'Move up':'Move down'} disabled={!q[i+by]||!!q[i+by].priority!==!!row.priority} onClick={()=>act('move',{by,id:row.id})}>{by<0?'↑':'↓'}</button>)}
 <button className="danger" onClick={()=>act('remove',{id:row.id})}>Remove</button></div></article>)}
 {!!q.length&&<button className="danger" onClick={()=>{if(confirm('Clear all waiting entries? Your current review will continue.'))act('clear',{confirm:'CLEAR'})}}>Clear waiting list</button>}
 </>}
 {tab==='Reviews'&&<>{!s.past.length&&<p>No completed or skipped games yet.</p>}{s.past.filter(matches).map(v=><article key={v.id}><b>{v.name} · {v.status}</b><p>{userName(v)} · {pretty(v.end)}</p><Rating row={v}/><button onClick={()=>act('restore',{id:v.id})}>Return to queue</button></article>)}<Archive kind="review"/></>}
 {tab==='Gifts'&&<>{s.gifts.map(g=><Gift g={g} key={g.id}/>)}<Archive kind="gift"/></>}
 {tab==='Settings'&&<Settings s={s} act={act}/>}
 {tab==='Overlays'&&<>{['main','queue','title','goal','alerts','starting','brb','ending','background'].map(view=><p key={view}><a href={'/?screen='+view} target="_blank" rel="noreferrer">{view} ↗</a> <button onClick={()=>navigator.clipboard.writeText(location.origin+'/?screen='+view)}>Copy URL</button></p>)}<div className="mini"><Panel b={s}/></div></>}
 </section>
 </main>
 <aside>
 <section className="box"><div className="split"><h2>TikFinity</h2><strong className="tag">{lost?'Retrying':status(s,t)}</strong></div>
 <p>{t-h.at<100000&&h.connected?'Bridge connected':'Start the local bridge and TikFinity'} · {h.at?Math.max(0,Math.floor((t-h.at)/1000))+'s since heartbeat':'No heartbeat'}</p>
 <p>{h.live?'Receiving events':'Waiting for LIVE'}{h.viewers!=null&&h.live?' · '+h.viewers+' watching':''}</p>
 <div className="goalDemo"><Goal b={{goal:s.goal,followers:s.followers+s.config.base}}/></div><p>Manual baseline + detected follows</p></section>
 <section className="box"><h2>Gift feed</h2><p>Private · newest first</p>{s.gifts.length===0&&<p>Gift senders will appear here.</p>}{s.gifts.slice(0,6).map(g=><Gift key={g.id} g={g}/>)}</section>
 <section className="box"><label><input type="checkbox" checked={keys} onChange={e=>enable(e.target.checked)}/> Keyboard shortcuts</label><p>Alt + N advances · Alt + P pauses · Alt + Z undoes. Keep this tab focused.</p>
 <details><summary>Recent actions</summary>{s.recent.map((v,i)=><p key={i}>{pretty(v.at)} · {v.op}</p>)}</details></section>
 </aside></div>
}
export default function Admin({rev,lost}){
 const [uid,user]=useState(null),[view,update]=useState(null),[err,say]=useState(''),[busy,lock]=useState(false),working=useRef(false)
 useEffect(()=>{const {data}=db.auth.onAuthStateChange((_,s)=>{user(s?.user?.id);if(!s)update(null)});return()=>data.subscription.unsubscribe()},[])
 const accept=data=>update(old=>!old||old.rev<=data.rev?data:old)
 useEffect(()=>{if(!uid)return;let active=true;const load=()=>api({op:'read'}).then(d=>{if(active)accept(d)}).catch(e=>{if(active)say(e.message)})
 load();const timer=setInterval(load,30000);return()=>{active=false;clearInterval(timer)}},[uid,rev])
 async function act(op,fields={}){
  if(working.current)return false
  working.current=true;lock(true);say('')
  try{accept(await api({op,requestId:crypto.randomUUID(),current:view.state.now?.id,expected:view.rev,...fields}));return true}
  catch(e){say(e.message);return false}finally{working.current=false;lock(false)}
 }
 if(!uid)return <Login/>
 return <div className="site host"><header className="mast"><Logo/><a href="/?screen=main" target="_blank" rel="noreferrer">Preview ↗</a><button onClick={()=>db.auth.signOut()}>Sign out</button></header>
 {err&&<div className="message split" role="alert">{err}<button onClick={()=>say('')}>Dismiss</button></div>}
 {view?<Control s={view.state} {...{act,busy,lost}}/>:<p>Connecting to the control room…</p>}</div>
}
