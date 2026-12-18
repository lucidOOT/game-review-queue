import test from 'node:test';
import assert from 'node:assert/strict';
import {makeInbox,parseEvent} from '../src/events.js';

const event=(event,data)=>({event,data:{uniqueId:'HostFan',...data}});
const chat=event('chat',{msgId:'c',comment:'!join Cool_Player'});
const gun=event('gift',{msgId:'g',giftName:'Money Gun'});
test('only complete commands or confirmed Money Guns change the queue',()=>{
 assert.equal(parseEvent(chat).name,'Cool_Player');
 assert.equal(parseEvent(event('chat',{comment:'!join hi!'})),undefined);
 assert.equal(parseEvent(event('gift',{giftName:'Rose'})),undefined);
 assert.equal(parseEvent(event('gift',{giftName:'Money Gun',giftType:1,repeatEnd:false})),undefined);
});
function setup(paused=false){
 let changes=[];
 let row;
 const inbox=makeInbox({getItem(){},setItem(){}},{
  async find(name){return row?.roblox_username===name?row:null},
  async paused(){return paused},
  async join(name){changes.push('join');return row={id:1,status:'waiting',roblox_username:name}},
  async prioritize(r){changes.push('move');r.skipped_at='now'}
 },()=>{});
 return {inbox,changes};
}
test('gift before or after !join promotes the same entry only once',async()=>{
 for(const order of [[chat,gun,gun],[gun,chat,chat]]){
  const {inbox,changes}=setup();
  for(const e of order)await inbox(e,true);
  assert.deepEqual(changes,['join','move']);
 }
});
test('a different sender cannot use a pending gift',async()=>{
 const {inbox,changes}=setup();
 await inbox(gun,true);
 await inbox(event('chat',{uniqueId:'OtherFan',comment:'!join Another'}),true);
 assert.deepEqual(changes,['join']);
});
test('paused joins and disabled priority are respected',async()=>{
 const a=setup(true);await a.inbox(chat,true);assert.deepEqual(a.changes,[]);
 const b=setup();await b.inbox(chat,false);await b.inbox(gun,false);assert.deepEqual(b.changes,['join']);
});
