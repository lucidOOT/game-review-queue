import {useCallback, useEffect, useRef, useState} from 'react';
import {supabase, stream} from './supabase';

export default function useQueue(){
  const [session,setSession] = useState(null);
  const [queue,setQueue] = useState([]);
  const [history,setHistory] = useState([]);
  const [paused,setPaused] = useState(false);
  const [offline,setOffline] = useState(false);
  const [loading,setLoading] = useState(true);
  const [historyError,setHistoryError] = useState(false);
  const request = useRef(0);
  const admin = !!session;

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const seq = ++request.current;
    const signal = AbortSignal.timeout(10000);
    try {
      const [rows,settings] = await Promise.all([
        supabase.from('review_queue').select('id,roblox_username,status,created_at,skipped_at')
          .in('status',['waiting','reviewing']).order('status').order('skipped_at',{ascending:true,nullsFirst:false})
          .order('created_at').order('id').abortSignal(signal),
        supabase.from('queue_settings').select('paused').abortSignal(signal).single()
      ]);
      if (seq !== request.current) return;
      if(rows.error || settings.error || !settings.data) throw Error();
      setPaused(settings.data.paused);
      setQueue(rows.data);
      setOffline(false);
    } catch {
      if(seq === request.current) setOffline(true);
    } finally {
      if(seq === request.current) setLoading(false);
    }
  },[]);

  const refreshHistory = useCallback(async () => {
    if (!admin) return;
    const {data,error} = await supabase.from('review_queue').select('id,roblox_username,status,created_at')
      .in('status',['completed','skipped']).order('created_at',{ascending:false}).limit(30);
    setHistoryError(!!error);
    if (!error) setHistory(data);
  },[admin]);

  useEffect(()=>{
    if (!supabase || stream) return;
    const {data} = supabase.auth.onAuthStateChange((_,next)=>{
      setSession(next);
      if (!next) setHistory([]);
    });
    return ()=>data.subscription.unsubscribe();
  },[]);

  useEffect(()=>{
    if (!supabase) return;
    let timer;
    function schedule(){
      clearTimeout(timer);
      timer = setTimeout(()=>{refresh();refreshHistory()},180);
    }
    refresh();
    refreshHistory();
    const channel = supabase.channel('review-updates')
      .on('postgres_changes',{event:'*',schema:'public',table:'review_queue'},schedule)
      .on('postgres_changes',{event:'*',schema:'public',table:'queue_settings'},schedule)
      .subscribe();
    // Completed rows can disappear under row-level security without a realtime event.
    const poll = setInterval(()=>{if(stream || !document.hidden) refresh()},stream ? 5000 : admin ? 8000 : 15000);
    window.addEventListener('online',schedule);
    window.addEventListener('focus',schedule);
    return ()=>{
      clearTimeout(timer);clearInterval(poll);
      window.removeEventListener('online',schedule);
      window.removeEventListener('focus',schedule);
      supabase.removeChannel(channel);
    };
  },[refresh,refreshHistory,admin]);

  const reviewing = queue.filter(item=>item.status==='reviewing');
  const waiting = queue.filter(item=>item.status==='waiting');
  return {admin,paused,offline,loading,refresh,refreshHistory,history,historyError,reviewing,current:reviewing[0],waiting};
}
