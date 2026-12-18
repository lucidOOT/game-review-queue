export const valid = name=>/^[A-Za-z0-9_]{3,20}$/.test(name);
const ttl = 30*60*1000;

export function parseEvent(frame) {
  const {event,data:d}=frame||{};
  if(!d || typeof d.uniqueId!=='string' || !/^[\w.]{1,64}$/.test(d.uniqueId)) return;
  const user=d.uniqueId.toLowerCase();
  const id=String(d.msgId??d.messageId??'');
  if(event==='chat'){
    const match=/^!join\s+@?([a-z0-9_]{3,20})$/i.exec(String(d.comment||'').trim());
    if(match) return {type:'join',user,name:match[1],id};
  }
  const gift=String(d.giftName??d.gift?.name??d.extendedGiftInfo?.name??'').trim();
  if(event==='gift' && /^money\s*gun$/i.test(gift)){
    if(Number(d.giftType??d.gift?.gift_type)===1 && ![true,1,'1','true'].includes(d.repeatEnd))return;
    const group=String(d.groupId||'');
    return {type:'gift',user,id:group&&group!=='0'?group:id};
  }
}

// Remember only command senders in this admin tab. Never publish chat or TikTok IDs.
export function makeInbox(store,api,log) {
  const key='lucid.inbox.v1';
  let state={links:{},pending:{},seen:{}};
  try {state=JSON.parse(store.getItem(key))||state} catch {}
  const save=()=>{try{store.setItem(key,JSON.stringify(state))}catch{}};
  return async function receive(frame,allowGift){
    const e=parseEvent(frame);
    if(!e || (e.type==='gift' && !allowGift))return;
    const now=Date.now(),u='@'+e.user;
    for(const dict of Object.values(state)){
      for(const [k,v] of Object.entries(dict)) if(v.until<now)delete dict[k];
    }
    const k=[u,e.type,e.id||Math.floor(now/10000)].join('/');
    if(state.seen[k])return;
    const until=now+ttl;
    if(e.type==='gift'){
      state.pending[u]={until};
      save();
    }
    try{
      const linked=state.links[u];
      let row=linked && await api.find(linked.name);
      if(row && row.id!==linked.id)row=null;
      if(e.type==='join'){
        if(row && row.roblox_username.toLowerCase()!==e.name.toLowerCase()){
          log(u+' already joined as '+row.roblox_username);return;
        }
        if(!row){
          row=await api.find(e.name);
          if(!row){
            if(await api.paused()){log(u+' · submissions paused');return}
            row=await api.join(e.name);
          }
          if(!row)throw Error('Join was not confirmed');
          state.links[u]={name:row.roblox_username,id:row.id,until:now+6*3600000};
          save();
        }
        log(u+' · in line as '+row.roblox_username);
      }
      if(allowGift && state.pending[u]){
        if(!row) log(u+' · Money Gun received, waiting 30 min for !join');
        else {
          if(row.status==='waiting' && !row.skipped_at)await api.prioritize(row);
          log(u+' · '+row.roblox_username+(row.status==='reviewing'?' already reviewing':' in priority line'));
          delete state.pending[u];
        }
      }
      state.seen[k]={until};save();
    }catch(err){log(u+' · '+err.message+' · check queue and retry')}
  }
}
