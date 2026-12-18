import React,{useEffect,useRef,useState} from 'react'
import {clock,useClock,status,userName,timeText,params} from './data'
export function Activity({row,t,b}){
 const active=!row.chat?'unknown':t-row.chat<b.activity*1000?'active':'quiet'
 const label={unknown:'No chat data',active:'Recent chat',quiet:'No recent chat'}[active]
 return <i className={'presence '+active} aria-label={label} title={label}>{active==='unknown'?'?':''}</i>
}
export function Points({row}){
 return <span className="score">{row?.avg??'—'}<small>/10</small> <small>· {row?.n||0} {row?.n===1?'vote':'votes'}</small></span>
}
export function Rating({row}){
 return <div className="ratings"><Points row={row}/><div className="bars">{row.hist.map((n,i)=><span key={i} title={(i+1)+' out of 10 · '+n+' votes'}><b>{n||''}</b><i style={{height:2+28*n/Math.max(1,...row.hist)}}/>{i+1}</span>)}</div>{row.host&&<p>Streamer score <b>{row.host}/10</b></p>}</div>
}
export function Logo(){return <span className="logo"><svg width="30" height="30" viewBox="0 0 32 32" fill="currentColor"><path d="M7 2h9L9 22h17l-3 8H0zM21 2h9l-5 15h-9z"/></svg>LUCID <span>REVIEWS</span></span>}
export function PriorityBanner(){return <div className="gold"><svg viewBox="0 0 42 32" width="1.6em" fill="currentColor"><path fillRule="evenodd" d="M2 4h30v14H19l-4 11H6l4-11H2zm4 4v6h22V8zM34 2l6-2v4l-6 1zm0 7h8v4h-8zm0 7 6 2v4l-6-3z"/></svg><div><b>MONEY GUN = SKIP THE LINE</b><small>PRIORITY AHEAD OF THE REGULAR QUEUE</small></div></div>}
function Line({r,i,b,t}){
 const ref=useRef(null),last=useRef(i)
 useEffect(()=>{const delta=last.current-i;if(delta&&ref.current&&!matchMedia('(prefers-reduced-motion: reduce)').matches)ref.current.animate([{transform:'translateY('+delta*104+'%)'},{transform:'translateY(0)'}],{duration:320,easing:'ease-out'});last.current=i},[i])
 return <div ref={ref} className={'item '+(r.priority?'highlight':'')}><b>{i+1}</b><div><strong>{r.name}</strong><small>{userName(r)}</small></div>{r.priority?<span className="star badge">⚡ PRIORITY</span>:null}<Activity row={r} b={b} t={t}/></div>
}
export function Panel({b,lost=false}){
 const t=useClock(),r=b.now,c=b.commands,signal=lost?'Retrying':status(b,t)
 return <div className="panelShell"><section className={'panel '+(b.auto?'promos':'')}>
 <header><b>GAME REVIEWS</b><small>{b.q.length} in line</small><span className={signal==='LIVE'?'green':''}>● {signal}</span></header>
 <div className="joinBox"><small>{b.paused?'SUBMISSIONS PAUSED':'JOIN FREE — COMMENT IN CHAT'}</small><b>!{c.join} game name</b><span>Example · !{c.join} Tower Builder</span></div>
 {b.auto&&<PriorityBanner/>}
 <div className="playing">
 <div className="split"><small>NOW REVIEWING</small><time>{r?timeText(t,r.start):'—'}</time></div>
 <strong>{r?.priority?'⚡ ':''}{r?.name||(b.q.length?'Starting soon':'Your game here')}</strong>
 <div className="owner">{r?<><Activity row={r} b={b} t={t}/>{userName(r)}</>:b.paused?'Check back soon':'Submit a Roblox game'}</div>
 <div className="split rate"><b>!{c.rate} 1–10</b><Points row={r}/></div></div>
 <div className="split nextLabel">UP NEXT <small>{b.health.viewers!=null&&signal==='LIVE'?b.health.viewers+' watching':''}</small></div>
 <div className="items">{b.q.slice(0,5).map((r,i)=><Line key={r.id} {...{r,i,b,t}}/>)}{!b.q.length&&<div className="vacant"><svg viewBox="0 0 80 70" width="24%" fill="none" stroke="currentColor" strokeWidth="4"><path d="M6 22 40 4l34 18v28L40 67 6 50zM6 22l34 18 34-18M40 40v27M23 13l34 18"/></svg><b>{b.paused?'Queue paused':'Be first in line'}</b><span>!{c.help} for commands</span></div>}</div>
 <footer>{b.q.length>5?'+'+(b.q.length-5)+' more in line · ':''}!{c.check} position</footer>
 </section></div>
}
function chime(volume,sound){
 if(!volume)return
 try{const ctx=new AudioContext();const amp=ctx.createGain();amp.connect(ctx.destination);amp.gain.value=0.0001
 const at=ctx.currentTime; amp.gain.exponentialRampToValueAtTime(volume/500,at+.025);amp.gain.exponentialRampToValueAtTime(.0001,at+.48)
 for(const [i,hz] of (sound==='ping'?[988]:[659,988]).entries()){const tone=ctx.createOscillator();tone.frequency.value=hz;tone.connect(amp);tone.start(at+i*.1);tone.stop(at+.5)}
 setTimeout(()=>ctx.close(),900)
 }catch{}
}
export function Alerts({b,filter='all',preview=null,mute=false}){
 const t=useClock(200)
 const a=preview||b.alerts.find(a=>t>=a.at&&t<a.until&&(filter==='all'||filter===a.kind))
 useEffect(()=>{if(a&&!mute)chime(b.volume,b.sound)},[a?.id])
 if(!a)return null
 return <div key={a.id} className={'alert '+a.kind} style={{'--tint':a.kind==='priority'?'#ffce61':b.color}}>
 <span>{a.kind==='priority'?'⚡':a.kind==='follow'?'♥':a.kind==='gift'?'✦':'◆'}</span><div><b>{a.head}</b><strong>{a.body}</strong></div></div>
}
export function Goal({b}){
 return <div className="goal"><div className="split"><b>FOLLOWER GOAL</b><span>{b.followers} / {b.goal}</span></div><div><i style={{width:Math.min(100,100*b.followers/b.goal)+'%'}}/></div></div>
}
function Title({b}){return <div className="ribbon"><b>REVIEWING YOUR ROBLOX GAMES</b><strong>!{b.commands.join} [game name]</strong></div>}
export function Screen({b,view,lost}){
 const sound=params.has('mute')
 if(view==='queue')return <Panel {...{b,lost}}/>
 if(view==='goal')return <Goal b={b}/>
 if(view==='title')return <Title b={b}/>
 if(view==='alerts')return <Alerts b={b} filter={params.get('kind')||'all'} mute={sound}/>
 if(view==='main'||view==='background')return <div className={'canvas '+view}>
  {view==='main'&&<><div className="cameraEdge"/><div className="panelPos"><Panel {...{b,lost}}/></div><div className="titlePos"><Title b={b}/></div><div className="goalPos"><Goal b={b}/></div><div className="alertPos"><Alerts b={b} mute={sound}/></div></>}
 </div>
 const title={starting:['Starting','soon'],brb:['Be right','back'],ending:['Thanks for','watching']}[view]||['Game','reviews']
 return <div className="canvas break"><Logo/><div className="stage"><small>ROBLOX GAME REVIEWS</small><h1>{title[0]}<br/><em>{title[1]}.</em></h1><p>{view==='ending'?b.past.length+' recent reviews · lucidqueue.netlify.app':b.paused?'Submissions paused':'!'+b.commands.join+' [game name]'}</p><div className="breakList">{b.q.slice(0,3).map((r,i)=><Line key={r.id} {...{r,i,b,t:clock()}}/>)}</div></div><div className="goalPos"><Goal b={b}/></div><div className="alertPos"><Alerts b={b} mute={sound}/></div></div>
}
