import {createHash} from 'node:crypto'
export function parse(frame,time=Date.now()){
 const d=frame?.data||{},event=String(frame?.event||'')
 const user=String(d.uniqueId||d.user?.uniqueId||'').toLowerCase()
 if(!/^[a-z0-9_.]{1,40}$/.test(user))return
 const e={user,nickname:String(d.nickname||d.user?.nickname||user).slice(0,60)}
 const chat=String(d.comment||'').trim().slice(0,400)
 const id=String(d.msgId||d.messageId||'')
 const group=String(d.groupId||'')
 const fallback=createHash('sha256').update([event,user,chat,d.giftId,d.createTime||Math.floor(time/10000)].join('|')).digest('hex')
 e.id=(id||fallback).slice(0,96)
 if(event==='chat')return {...e,type:'chat',comment:chat.startsWith('!')?chat:''}
 if(event==='follow')return {...e,type:'follow'}
 if(event==='gift'){
   const streak=Number(d.giftType??d.gift?.gift_type)===1
   const final=!streak||[true,1,'1','true'].includes(d.repeatEnd)
   return {...e,type:'gift',gid:String(d.giftId||d.gift?.id||'').slice(0,16),
    gift:String(d.giftName||d.gift?.name||d.extendedGiftInfo?.name||'').slice(0,60),
    streak,final,count:Number(d.repeatCount||1),id:group&&group!=='0'?group.slice(0,96):e.id,
    confirmed:!!id&&final&&d.isTest!==true&&d.test!==true}
 }
}
