import fs from 'node:fs'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import net from 'node:net'
import {fileURLToPath} from 'node:url'
import {parse} from './events.mjs'
const home=path.dirname(fileURLToPath(import.meta.url))
process.chdir(home)
const key=fs.readFileSync('bridge.key','utf8').trim()
const {endpoint,apikey}=JSON.parse(fs.readFileSync('client.json','utf8'))
if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/lucid-live$/.test(endpoint))throw Error('Invalid endpoint')
const lock=net.createServer(c=>c.destroy())
lock.on('error',()=>process.exit(0))
lock.listen(39871,'127.0.0.1',start)
function start(){
 const db=new DatabaseSync('events.sqlite')
 db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS inbox(id INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT NOT NULL)')
 const push=db.prepare('insert into inbox(body) values(?)')
 const read=db.prepare('select * from inbox order by id limit 70')
 const drop=db.prepare('delete from inbox where id<=?')
 let ws,connected=false,live=false,room='',viewers=null,lastEvent=0,retry=1000,sending=false,next=0,failures=0,lastSend=null,code=0,stopping=false
 const activity=new Map()
 const queue=e=>push.run(JSON.stringify(e))
 function status(){
   const data={connected,live,lastEvent,lastSend,code,failures,updated:Date.now(),queued:db.prepare('select count(*) as n from inbox').get().n}
   fs.writeFileSync('status.json',JSON.stringify(data))
 }
 function heartbeat(){
   queue({type:'health',connected,live,room,viewers,lastEvent})
   status()
 }
 function open(){
  if(stopping)return
  ws=new WebSocket('ws://localhost:21213/')
  ws.onopen=()=>{connected=true;retry=1000;heartbeat()}
  ws.onmessage=({data})=>{
    let frame
    try{frame=JSON.parse(data)}catch{return}
    if(!frame||typeof frame!=='object')return
    const d=frame.data||{},type=frame.event
    if(type==='streamEnd'||type==='disconnected'||type==='disconnect'){live=false;viewers=null;heartbeat();return}
    if(!['roomUser','chat','gift','follow','member','like','share','subscribe','connected'].includes(type))return
    if(d.isTest===true||d.test===true||frame.isTest===true)return
    const at=Date.now(),before=live
    lastEvent=at;live=true
    if(d.roomId)room=String(d.roomId).slice(0,30)
    if(type==='roomUser'&&Number.isSafeInteger(d.viewerCount))viewers=d.viewerCount
    if(!before)heartbeat()
    const e=parse(frame,at)
    if(!e)return
    if(e.type==='chat'&&!e.comment){
     if(at-(activity.get(e.user)||0)<60000)return
     activity.set(e.user,at)
    }
    if(e.type==='gift'&&!e.final)return
    queue(e)
  }
  ws.onerror=()=>ws.close()
  ws.onclose=()=>{connected=false;live=false;viewers=null;heartbeat();if(!stopping)setTimeout(open,retry);retry=Math.min(15000,retry*2)}
 }
 async function send(){
   if(sending||Date.now()<next)return
   const batch=read.all()
   if(!batch.length)return
   sending=true
   try{
    const r=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(18000),headers:{'Content-Type':'application/json',apikey,'x-lucid-bridge':key},body:JSON.stringify({op:'events',events:batch.map(x=>JSON.parse(x.body))})})
    code=r.status
    if(!r.ok||!(await r.json()).ok)throw Error('Retry')
    drop.run(batch.at(-1).id);failures=0;lastSend=Date.now()
   }catch{failures++;next=Date.now()+Math.min(30000,1000*2**Math.min(5,failures))}
   finally{sending=false;status()}
 }
 fs.rmSync('stop.flag',{force:true})
 open();heartbeat()
 setInterval(send,450)
 setInterval(()=>{if(connected||live)heartbeat();activity.clear()},40000)
 setInterval(async()=>{
   if(!fs.existsSync('stop.flag')||stopping)return
   stopping=true;ws?.close();connected=false;live=false;heartbeat();await send();process.exit(0)
 },2000)
}
