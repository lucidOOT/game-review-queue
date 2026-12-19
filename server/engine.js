// Pure queue transitions shared by the Edge Function and isolated rehearsals.
export const defaults={paused:false,goal:100,base:0,duration:5,volume:0,sound:'chime',color:'#60e5ff',hidden:[],commands:{join:'join',check:'check',leave:'leave',rate:'rate',help:'help'},qualifiers:[],activity:180}
export function initial(){
 return {q:[],now:null,past:[],gifts:[],seen:{},pending:{},last:{},limits:{},alerts:[],followers:0,observed:{},config:structuredClone(defaults),auto:false,health:{},seq:0,undo:[],recent:[]}
}
const clean=(v,n=80)=>String(v??'').normalize('NFKC').replace(/[\p{Cc}\p{Cf}<>]/gu,'').trim().replace(/\s+/g,' ').slice(0,n)
export const handle=v=>{const h=clean(v,65).replace(/^@/,'').toLowerCase();return /^[a-z0-9_.]{1,40}$/.test(h)?h:''}
function requireOk(value,msg='Invalid request'){if(!value)throw Error(msg)}
export function game(v){
 let text=clean(v,400)
 requireOk(text.length>=2,'Use a game name or a Roblox game URL')
 if(/^(https?:\/\/|www\.|roblox\.com\/)/i.test(text)){
  let u;try{u=new URL(text.startsWith('http')?text:'https://'+text)}catch{throw Error('Invalid Roblox link')}
  const m=u.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?games\/(\d{1,20})(?:\/([^/]+))?\/?$/i)
  requireOk(['www.roblox.com','roblox.com'].includes(u.hostname)&&m&&!u.password&&!u.username,'Use a roblox.com/games link')
  return {name:clean(decodeURIComponent(m[2]||'Place '+m[1]).replace(/-/g,' '))||'Place '+m[1],url:'https://www.roblox.com/games/'+m[1]}
 }
 requireOk(text.length<=80&&/[\p{L}\p{N}]/u.test(text)&&!/(?:\w+:\/\/|\b\S+\.(?:com|net|xyz|gg|org|io|app|ru|co|me)\b)/i.test(text),'Use a game name up to 80 characters')
 return {name:text,url:'https://www.roblox.com/discover/?Keyword='+encodeURIComponent(text)}
}
export function score(row){
 let hist=Array(10).fill(0),sum=0,n=0
 for(const v of Object.values(row?.votes||{})){hist[v-1]++;sum+=v;n++}
 return {avg:n?Math.round(sum*10/n)/10:null,n,hist}
}
export function board(s){
 function pub(r){
  if(!r)return null
  const {id,name,user,at,start,end,priority,host,status}=r
  return {id,name,user,at,start,end,priority:!!priority,host,status,chat:s.last['@'+user]||0,...score(r)}
 }
 const {paused,commands,activity,goal,base,color,volume,duration,sound,hidden}=s.config
 return {now:pub(s.now),q:s.q.map(pub),past:s.past.filter(x=>x.status==='completed').slice(0,40).map(pub),
  health:{...s.health,room:undefined},alerts:s.alerts,auto:s.auto,goal,followers:s.followers+base,paused,commands,activity,color,volume,duration,sound,hidden}
}
export function adminView(s){
 return {...board(s),q:s.q.map(r=>({...r,chat:s.last['@'+r.user]||0})),now:s.now&&{...s.now,chat:s.last['@'+s.now.user]||0,...score(s.now),votes:undefined},past:s.past.map(r=>({...r,...score(r),votes:undefined})),gifts:s.gifts,config:s.config,observed:s.observed,recent:s.recent,undo:s.undo.at(-1)?.label,followers:s.followers}
}
export const MONEY_GUN='7168'
const moneyName=name=>/^money\s*gun$/i.test(name)
export function apply(s,a,{time=Date.now(),journal=[]}={}){
 const cfg=s.config,t=time,cmd=cfg.commands
 s.auto=cfg.moneyGun===true
 const next=()=>++s.seq
 function record(kind,data){journal.push({kind,at:t,...data})}
 function announce(kind,head,body){
  if(cfg.hidden.includes(kind))return
  s.alerts=s.alerts.filter(x=>x.until>t)
  const priority=kind==='priority'
  const insertAt=priority?s.alerts.findIndex(x=>x.at>t&&x.kind!=='priority'):-1
  const rest=insertAt<0?[]:s.alerts.splice(insertAt)
  const at=Math.max(t,(s.alerts.at(-1)?.until||0)+200)
  if(!priority&&at>t+60000)return
  const until=at+cfg.duration*1000
  s.alerts.push({id:next(),at,until,kind,head:clean(head,70),body:clean(body,96)})
  for(const item of rest){
   const start=s.alerts.at(-1).until+200
   if(start>t+60000)break
   s.alerts.push({...item,at:start,until:start+item.until-item.at})
  }
 }
 function order(){s.q.sort((x,y)=>x.priority||y.priority?(x.priority||Infinity)-(y.priority||Infinity):(x.slot??x.id)-(y.slot??y.id))}
 function save(label){
  s.undo.push({label,q:structuredClone(s.q),now:structuredClone(s.now),past:s.past.slice(0,4),at:t})
  while(s.undo.length>8|| (s.undo.length>1 && JSON.stringify(s.undo).length>180000))s.undo.shift()
 }
 function notify(user,msg){announce('command','@'+user,msg);return msg}
 function spotlight(row){
  const n=s.q.indexOf(row)+1
  announce('priority','@'+row.user,(n===1?'UP NEXT':'PRIORITY #'+n)+' · '+row.name)
 }
 function queue(user,value,display,source,edit=false){
  const parsed=game(value)
  const old=s.q.find(r=>r.user===user)
  requireOk(user&&user!==s.now?.user,'Already under review')
  if(old){
    requireOk(edit&&old.source==='chat','Already in line')
    if(old.name===parsed.name&&old.url===parsed.url)return 'Already #'+(s.q.indexOf(old)+1)
    Object.assign(old,parsed,{changed:t});return 'Updated · still #'+(s.q.indexOf(old)+1)
  }
  requireOk(!cfg.paused||source==='host','Submissions paused')
  requireOk(s.q.length<250,'Queue is full')
  const key='@'+user
  const priority=source!=='web'?s.pending[key]?.rank:0
  if(priority)delete s.pending[key]
  const row={id:next(),user,display:clean(display,60)||user,source,at:t,priority:priority||0,status:'waiting',...parsed}
  s.q.push(row);order()
  if(priority){
   const g=s.gifts.find(g=>g.id===priority)
   if(g)g.action='Promoted after join'
   record('priority',{user,id:row.id,gift:priority});spotlight(row)
  }
  else announce('join','@'+user+' joined · #'+(s.q.indexOf(row)+1),row.name)
  return 'Joined · #'+(s.q.indexOf(row)+1)
 }
 function chat(e,user){
  const key='@'+user
  if(s.q.some(r=>r.user===user)||s.now?.user===user)s.last[key]=t
  const m=String(e.comment||'').trim().match(/^!([a-z0-9]+)(?:\s+(.+))?$/i);if(!m)return
  const op=Object.keys(cmd).find(k=>cmd[k]===m[1].toLowerCase());if(!op)return
  if(t-(s.limits[key]||0)<1800)return
  s.limits[key]=t
  const arg=m[2]||''
  if(op==='join'){
    const known=s.q.some(r=>r.user===user)
    const msg=queue(user,arg,e.nickname,'chat',true);s.last[key]=t
    if(known)notify(user,msg)
  }
  if(op==='check'){
    const i=s.q.findIndex(r=>r.user===user)
    notify(user,user===s.now?.user?'Reviewing now':i>=0?'#'+(i+1)+' of '+s.q.length:'Join with !'+cmd.join+' game name')
  }
  if(op==='leave'){
    const i=s.q.findIndex(r=>r.user===user&&r.source==='chat')
    if(i>=0)s.q.splice(i,1)
    notify(user,i>=0?'Left the queue':'No pending chat submission')
  }
  if(op==='rate'){
    requireOk(s.now,'No active review');requireOk(/^(10|[1-9])$/.test(arg),'Rate from 1 to 10')
    s.now.votes[key]=Number(arg)
  }
  if(op==='help')announce('command','!'+cmd.join+' game name  ·  !'+cmd.check,'!'+cmd.leave+'  ·  !'+cmd.rate+' 1–10  ·  !'+cmd.help)
 }
 function event(e){
  if(e.type==='health'){
    const h=s.health
    s.health={at:t,connected:e.connected===true,live:e.live===true,viewers:Number.isSafeInteger(e.viewers)&&e.viewers>=0?e.viewers:null,lastEvent:e.lastEvent||h.lastEvent||0,room:clean(e.room,32)}
    if(h.room&&s.health.room&&s.health.room!==h.room)s.last={}
    return
  }
  const user=handle(e.user);if(!user||!['gift','follow','chat','activity'].includes(e.type))return
  const key='@'+user
  const dedup=e.type+':'+user+':'+clean(e.id,100)
  if(!e.id||s.seen[dedup])return
  if(e.type==='gift'&&e.streak&&!e.final)return
  s.seen[dedup]=t
  s.health.lastEvent=t
  if(e.type==='chat'){
    try{chat(e,user)}catch(err){notify(user,err.message)}
  }
  if(e.type==='follow'){
   if(!s.seen['followed:'+key]){s.seen['followed:'+key]=t;s.followers++;announce('follow','New follower','@'+user)}
  }
  if(e.type==='gift'){
   const gift=clean(e.gift,64),gid=String(e.gid||'')
   const valid=/^[1-9]\d{0,14}$/.test(gid)&&gift.length>0
   if(valid)s.observed[gid]=gift
   const g={id:next(),user,gift:gift||'Gift',gid:valid?gid:'',count:Math.max(1,Math.min(99999,Math.floor(Number(e.count)||1))),at:t,action:'Received'}
   const matches=gid===MONEY_GUN||cfg.qualifiers.some(x=>x.id===gid&&moneyName(x.name))
   if(s.auto&&valid&&moneyName(gift)&&matches&&e.confirmed===true&&e.final===true){
     const r=s.q.find(r=>r.user===user&&r.source!=='web')
     if(r){
       if(r.priority)g.action='Already priority'
       else {r.priority=g.id;r.changed=t;order();g.action='Promoted';record('priority',{user,id:r.id,gift:g.id})}
       spotlight(r)
     }else if(s.now?.user===user){
       g.action='Currently reviewing';announce('priority','@'+user,'Now reviewing · '+s.now.name)
     }else{
       s.pending[key]??={rank:g.id,at:t};g.action='Pending join'
       announce('priority','@'+user,'Priority saved · !'+cmd.join+' game name')
     }
   }else announce('gift','@'+user,g.gift+' ×'+g.count)
   s.gifts=[g,...s.gifts].slice(0,150);record('gift',g)
  }
 }
 for(const [k,v] of Object.entries(s.limits))if(t-v>60000)delete s.limits[k]
 for(const [k,v] of Object.entries(s.seen))if(t-v>86400000)delete s.seen[k]
 for(const [k,v] of Object.entries(s.last))if(t-v>86400000)delete s.last[k]
 if(Object.keys(s.seen).length>4000)s.seen=Object.fromEntries(Object.entries(s.seen).slice(-3500))
 if(a.op==='events'){for(const e of a.events)event(e);return}
 if(a.op==='web')return queue(a.user,a.game,a.user,'web')
 if(a.op==='test'){announce(a.kind,'Preview · '+clean(a.kind,20),'Local animation check');return}
 const row=s.q.find(r=>r.id===a.id)
 const idx=s.q.indexOf(row)
 function finish(status){
  requireOk(s.now&&s.now.id===a.current,'Review changed. Refresh first.')
  const r={...s.now,end:t,status}
  s.past=[r,...s.past].slice(0,100)
  record('review',{review:r,score:score(r)})
  if(status==='completed')announce('complete','Review complete',r.name+' · '+(score(r).avg??'—')+'/10')
  s.now=null
 }
 if(['start','next','complete','skip','remove','add','edit','move','priority','clear','restore','reset','host'].includes(a.op))save(a.op)
 switch(a.op){
 case 'start':case 'next':
  if(a.op==='next'&&s.now)finish('completed')
  requireOk(!s.now&&s.q.length&&s.q[0].id===a.id,'Next game changed. Check the queue.')
  s.now={...s.q.shift(),start:t,votes:{},status:'reviewing'};break
 case 'complete':finish('completed');break
 case 'skip':finish('skipped');break
 case 'remove':requireOk(row);s.q.splice(idx,1);break
 case 'clear':requireOk(a.confirm==='CLEAR');s.q=[];break
 case 'add':queue(handle(a.user),a.game,a.user,'host');break
 case 'edit':{
  const r=row||(a.id===s.now?.id?s.now:null);requireOk(r);Object.assign(r,game(a.game));break
 }
 case 'move':{
  requireOk(row);const j=idx+Math.sign(a.by);requireOk(s.q[j]&&!!row.priority===!!s.q[j].priority,'Move within the same group')
  const other=s.q[j]
  if(row.priority)[row.priority,other.priority]=[other.priority,row.priority]
  else [row.slot,other.slot]=[other.slot??other.id,row.slot??row.id]
  s.q[idx]=other;s.q[j]=row;break
 }
 case 'priority':requireOk(row);row.priority=row.priority?0:next();order();break
 case 'restore':{
  const i=s.past.findIndex(r=>r.id===a.id);requireOk(i>=0)
  const r=s.past[i];requireOk(!s.q.some(x=>x.user===r.user)&&s.now?.user!==r.user,'Already in queue')
  s.past.splice(i,1);s.q.push({...r,slot:next(),status:'waiting',votes:undefined,end:undefined,start:undefined,host:undefined});order();break
 }
 case 'host':case 'reset':
  requireOk(s.now&&s.now.id===a.current)
  if(a.op==='reset')s.now.start=t
  else {requireOk(Number.isInteger(a.value)&&a.value>=1&&a.value<=10);s.now.host=a.value}break
 case 'undo':{
  const u=s.undo.pop();requireOk(u,'Nothing to undo')
  const after=s.q.filter(r=>r.at>u.at&&!u.q.some(x=>x.id===r.id||x.user===r.user)&&r.user!==u.now?.user)
  if(u.now&&s.now?.id===u.now.id)u.now.votes=s.now.votes
  const old=new Map(s.q.map(r=>[r.id,r]))
  s.q=u.q.map(r=>old.get(r.id)?.changed>u.at?old.get(r.id):r).concat(after);order()
  s.now=u.now
  const ids=new Set([...s.q,...u.past,s.now].filter(Boolean).map(r=>r.id))
  s.past=u.past.concat(s.past.filter(r=>!ids.has(r.id)));s.alerts=[];break
 }
 case 'pause':cfg.paused=!cfg.paused;break
 case 'settings':{
  const c=a.config
  for(const [k,lo,hi] of [['volume',0,100],['duration',2,12],['goal',1,100000000],['base',0,100000000],['activity',10,3600]]){
   requireOk(Number.isInteger(c[k])&&c[k]>=lo&&c[k]<=hi,'Invalid '+k);cfg[k]=c[k]
  }
  requireOk(/^#[a-f0-9]{6}$/i.test(c.color));cfg.color=c.color
  cfg.hidden=['join','command','follow','gift','complete','priority'].filter(k=>c.hidden.includes(k))
  cfg.sound=c.sound==='ping'?'ping':'chime'
  for(const k of Object.keys(cmd)){const x=c.commands[k];requireOk(/^[a-z0-9]{1,14}$/.test(x),'Use lowercase letters or numbers');cmd[k]=x}
  requireOk(new Set(Object.values(cmd)).size===5,'Commands must be unique')
  if(typeof c.moneyGun==='boolean'){
   cfg.moneyGun=c.moneyGun;s.auto=c.moneyGun
   cfg.qualifiers=Object.entries(s.observed).filter(([id,name])=>moneyName(name)&&c.qualifiers.some(g=>g.id===id&&g.name===name)).map(([id,name])=>({id,name}))
  }
  break
 }
 default:throw Error('Unknown operation')
 }
 s.recent=[{op:a.op,at:t,id:a.id||a.current},...s.recent].slice(0,40)
 record('action',s.recent[0])
}

