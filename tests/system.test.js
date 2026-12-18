import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,apply,board,game,score,adminView} from '../server/engine.js'
import {parse} from '../bridge/events.mjs'
const factory=(rehearsal=false)=>{
 const s=initial(),journal=[]
 let t=1700000000000,n=0
 const perform=(op,args={})=>apply(s,{op,...args},{time:t+=2100,rehearsal,journal})
 const send=(user,comment,id=String(++n))=>parse({event:'chat',data:{uniqueId:user,comment,msgId:id,nickname:'Display'}})
 const gift=(user,id,final=true)=>parse({event:'gift',data:{uniqueId:user,giftName:'Money Gun',giftType:1,groupId:id,msgId:String(++n),giftId:12345,repeatEnd:final,repeatCount:3}})
 const emit=(...events)=>perform('events',{events})
 s.config.qualifiers=[{id:'12345',name:'Money Gun'}]
 return {s,perform,send,gift,emit,journal}
}
test('batch FIFO, one entry per handle, corrections preserve position, check, help and leave',()=>{
 const {s,send,emit}=factory()
 emit(...Array.from({length:60},(_,i)=>send('player'+i,'!join Game '+i)))
 assert.equal(s.q.length,60);assert.equal(s.q[59].user,'player59')
 emit(send('player0','!join Better Title'));assert.equal(s.q[0].name,'Better Title');assert.equal(s.q.length,60)
 emit(send('player1','!leave'));assert.equal(s.q[1].user,'player2')
 const small=factory()
 small.emit(small.send('p1','!join My Game'));small.emit(small.send('p1','!check'));assert.match(small.s.alerts.at(-1).body,/#1/)
 small.emit(small.send('p1','!help'));assert.match(small.s.alerts.at(-1).head,/join/)
 assert(small.s.alerts.every((e,i,a)=>!i||e.at>=a[i-1].until))
})
test('isolated Money Gun simulation, pending gift order, final streak only, repeated delivery',()=>{
 const {s,perform,emit,send,gift,journal}=factory(true)
 emit(send('host','!join First'),send('wait','!join Second'),send('b','!join Third'))
 perform('start',{id:s.q[0].id})
 emit(gift('a','group-a',false));assert.equal(s.gifts.length,0)
 emit(gift('a','group-a'),gift('b','group-b'),gift('b','group-b'),send('a','!join Fourth'))
 assert.deepEqual(s.q.map(x=>x.user),['a','b','wait']);assert.equal(s.now.user,'host')
 assert.equal(s.gifts.length,2);assert.equal(journal.filter(x=>x.kind==='priority').length,2)
 assert.equal(s.q[0].priority,s.gifts[1].id)
})
test('production never converts a gift into priority, including a matching gift ID',()=>{
 const {s,emit,send,gift}=factory()
 emit(send('user','!join My Simulator'),gift('user','test'))
 assert.equal(s.q[0].priority,0);assert.equal(s.auto,false);assert.equal(s.gifts.length,1)
 const publicView=JSON.stringify(board(s));for(const k of ['Display','pending','observed','giftId','nickname','limits','"gifts"'])assert(!publicView.includes(k))
})
test('vote update, distribution, streamer score, skip, restore, complete, undo and restart',()=>{
 const {s,perform,emit,send}=factory()
 emit(send('p1','!join First'),send('p2','!join Second'))
 perform('start',{id:s.q[0].id});let current=s.now.id
 emit(send('v1','!rate 5'),send('v2','!rate 10'),send('v3','!rate 20'))
 emit(send('v1','!rate 8'));assert.equal(score(s.now).avg,9);assert.equal(score(s.now).n,2);assert.equal(score(s.now).hist[7],1)
 perform('host',{current,value:7});perform('reset',{current});perform('complete',{current})
 const restored=JSON.parse(JSON.stringify(s));assert.equal(board(restored).past[0].avg,9);assert.equal(restored.past[0].host,7)
 perform('undo');assert.equal(s.now.id,current);assert.equal(s.past.length,0)
 perform('skip',{current});perform('restore',{id:current});assert.equal(s.q.length,2)
 perform('priority',{id:current});assert.equal(s.q[0].id,current);perform('priority',{id:current})
 perform('move',{id:current,by:-1});assert.equal(s.q[0].id,current)
 perform('clear',{confirm:'CLEAR'});perform('undo');assert.equal(s.q.length,2)
})
test('URL normalization, pause, duplicates, admin actions, disconnect and reconnect',()=>{
 const {s,perform,emit,send}=factory()
 assert.equal(game('https://www.roblox.com/games/12345/My-Place?privateServerLinkCode=hidden').url,'https://www.roblox.com/games/12345')
 assert.throws(()=>game('https://roblox.com.example.net/games/1234'))
 perform('pause');emit(send('u','!join Some Game'));assert.equal(s.q.length,0)
 perform('add',{user:'u',game:'Some Game'});assert.equal(s.q.length,1)
 const id=s.q[0].id;perform('edit',{id,game:'Other Game'});assert.equal(s.q[0].name,'Other Game')
 perform('remove',{id});assert(!s.q.length)
 perform('pause');const event=send('xx','!join My Game');emit(event,event)
 assert.equal(s.q.length,1);emit({type:'health',connected:false});emit({type:'health',connected:true,live:true})
 assert(adminView(s).health.connected);assert.equal(s.q.length,1)
})
