import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { isConfigured, supabase } from './supabase';

// Stream overlay: open the site with ?stream at the end of the link.
const isStream = new URLSearchParams(window.location.search).has('stream');

const validUsername = (value) => /^[A-Za-z0-9_]{3,20}$/.test(value.trim());

export default function App() {
  const [username, setUsername] = useState('');
  const [queue, setQueue] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [adminTab, setAdminTab] = useState('queue');

  const isAdmin = Boolean(session);

  const loadQueue = useCallback(async () => {
    if (!supabase) { setLoading(false); return; }
    const { data, error: fetchError } = await supabase
      .from('review_queue')
      .select('id, roblox_username, status, created_at, skipped_at')
      .in('status', ['waiting', 'reviewing'])
      .order('status') // 'reviewing' sorts before 'waiting'
      .order('skipped_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true });
    if (fetchError) setError(fetchError.message);
    else setQueue(data || []);
    setLoading(false);
  }, []);

  const loadPaused = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from('queue_settings').select('paused').single();
    if (data) setPaused(data.paused);
  }, []);

  const loadHistory = useCallback(async () => {
    if (!supabase || !isAdmin) return;
    const { data, error: fetchError } = await supabase
      .from('review_queue')
      .select('id, roblox_username, status, created_at')
      .in('status', ['completed', 'skipped'])
      .order('created_at', { ascending: false })
      .limit(30);
    if (!fetchError) setHistory(data || []);
  }, [isAdmin]); // not session: it is a new object on every read, which restarts the effect below forever

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    loadQueue();
    loadPaused();
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    const channel = supabase.channel('public-review-queue')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'review_queue' }, () => {
        loadQueue();
        loadHistory();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'queue_settings' }, loadPaused)
      .subscribe();
    // Viewers get no live event when a review finishes (the row becomes hidden to them), so re-check too.
    const refresh = setInterval(() => { loadQueue(); loadPaused(); }, 15000);
    return () => {
      clearInterval(refresh);
      authListener.subscription.unsubscribe();
      supabase.removeChannel(channel);
    };
  }, [loadQueue, loadHistory, loadPaused]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const current = queue.find((item) => item.status === 'reviewing');
  const waiting = queue.filter((item) => item.status === 'waiting');
  const myPosition = useMemo(() => {
    const found = queue.findIndex((item) =>
      item.roblox_username.toLowerCase() === username.trim().toLowerCase()
    );
    return found >= 0 ? found + 1 : null;
  }, [queue, username]);

  async function submitEntry(event) {
    event.preventDefault();
    setError(''); setNotice('');
    const clean = username.trim();
    if (!validUsername(clean)) {
      setError('Enter a Roblox username with 3–20 letters, numbers, or underscores.');
      return;
    }
    if (!supabase) return;
    setSubmitting(true);
    const { error: insertError } = await supabase.from('review_queue').insert({
      roblox_username: clean,
      status: 'waiting'
    });
    setSubmitting(false);
    if (insertError) {
      setError({
        23505: 'That username is already in the active queue.',
        42501: 'The queue is paused right now. Try again soon!'
      }[insertError.code] || 'Could not join the queue. Please try again.');
      loadPaused();
      return;
    }
    setNotice(`${clean}, you're in the queue!`);
    setUsername('');
    loadQueue();
  }

  async function login(event) {
    event.preventDefault(); setError(''); setLoginBusy(true);
    const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
    setLoginBusy(false);
    if (loginError) setError('Login failed. Check your email and password.');
    else { setPassword(''); setNotice('Admin signed in.'); }
  }

  async function logout() {
    await supabase.auth.signOut();
    setNotice('Signed out.');
  }

  async function changeStatus(id, status) {
    setError(''); setNotice('');
    const { error: updateError } = await supabase
      .from('review_queue').update({ status }).eq('id', id);
    if (updateError) setError(updateError.message);
    else { setNotice('Queue updated.'); await loadQueue(); await loadHistory(); }
  }

  async function moveToFront(item) {
    setError(''); setNotice('');
    const { error: skipError } = await supabase
      .from('review_queue').update({ skipped_at: new Date().toISOString() }).eq('id', item.id);
    if (skipError) setError(skipError.message);
    else { setNotice(`${item.roblox_username} skipped the line.`); loadQueue(); }
  }

  async function togglePaused() {
    setError(''); setNotice('');
    // .single() turns a blocked update (0 rows) into an error instead of a silent no-op.
    const { data, error: pauseError } = await supabase
      .from('queue_settings').update({ paused: !paused }).eq('id', true).select('paused').single();
    if (pauseError) { setError('Could not change the pause setting. Please try again.'); return; }
    setPaused(data.paused);
    setNotice(data.paused ? 'Queue paused for everyone.' : 'Queue is open again.');
  }

  async function removeEntry(id) {
    if (!window.confirm('Remove this submission from the queue?')) return;
    const { error: deleteError } = await supabase.from('review_queue').delete().eq('id', id);
    if (deleteError) setError(deleteError.message);
    else { setNotice('Submission removed.'); loadQueue(); loadHistory(); }
  }

  async function nextGame() {
    setError(''); setNotice('');
    if (current) {
      const { error: finishError } = await supabase
        .from('review_queue').update({ status: 'completed' }).eq('id', current.id);
      if (finishError) { setError(finishError.message); return; }
    }
    const next = waiting[0];
    if (next) {
      const { error: startError } = await supabase
        .from('review_queue').update({ status: 'reviewing' }).eq('id', next.id);
      if (startError) { setError(startError.message); return; }
      setNotice(`Now reviewing ${next.roblox_username}.`);
    } else {
      setNotice('No one is waiting right now.');
    }
    await loadQueue(); await loadHistory();
  }

  if (!isConfigured) {
    return <main className="page"><section className="panel setup">
      <div className="brand-mark">GR</div><p className="eyebrow">SETUP REQUIRED</p>
      <h1>Connect your Supabase project</h1>
      <p>Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to your Netlify environment variables, then redeploy.</p>
    </section></main>;
  }

  if (isStream) {
    return <main className="stream">
      <p className="eyebrow">NOW REVIEWING</p>
      <h1>{current ? current.roblox_username : 'Starting soon'}</h1>
      <p className="eyebrow">UP NEXT</p>
      {waiting.length ? <ol>{waiting.slice(0, 5).map((item) => <li key={item.id}>{item.roblox_username}</li>)}</ol>
        : <p className="stream-empty">No one waiting. You could be next!</p>}
      {waiting.length > 5 && <p className="stream-empty">+{waiting.length - 5} more in line</p>}
      <p className="stream-join">{paused ? 'Queue is paused' : <>Join at <b>{window.location.host}</b></>}</p>
    </main>;
  }

  return (
    <main className="page">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">GR</span><span>GAME REVIEW <b>LIVE</b></span></a>
        <div className="live-pill"><i /> LIVE QUEUE</div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">ROBLOX COMMUNITY REVIEWS</p>
          <h1>Get your game<br /><span>in the spotlight.</span></h1>
          <p className="subhead">Drop your Roblox username to join the live review queue. Keep an eye on your place in line!</p>
          <div className="hero-stats">
            <div><strong>{waiting.length}</strong><span>WAITING</span></div>
            <div><strong>{current ? '1' : '0'}</strong><span>IN REVIEW</span></div>
          </div>
        </div>
        <div className="submit-card">
          <div className="card-icon">＋</div>
          <p className="eyebrow">YOUR TURN STARTS HERE</p>
          <h2>Join the queue</h2>
          <p className="muted">Enter your Roblox username exactly as it appears on Roblox.</p>
          <form onSubmit={submitEntry}>
            <label htmlFor="roblox">ROBLOX USERNAME</label>
            <input id="roblox" value={username} onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. BuilderAlex" maxLength={20} autoComplete="off" />
            <button className="primary-btn" disabled={submitting || paused}>
              {paused ? 'QUEUE PAUSED' : submitting ? 'JOINING…' : 'JOIN THE QUEUE'} <span>→</span>
            </button>
          </form>
          {myPosition && <div className="position-callout">You're currently #{myPosition} in the active queue.</div>}
          <p className="fine-print">One active entry per Roblox username.</p>
        </div>
      </section>

      {(notice || error) && <div className={error ? 'alert error' : 'alert success'}>{error || notice}<button onClick={() => {setError('');setNotice('');}}>×</button></div>}

      <section className="queue-section">
        <div className="section-heading">
          <div><p className="eyebrow">THE LINEUP</p><h2>Live review queue</h2></div>
          <span className="refresh-label"><i /> UPDATES LIVE</span>
        </div>
        <div className="queue-layout">
          <div className="queue-list">
            {loading ? <div className="empty-state">Loading the queue…</div> :
              queue.length === 0 ? <div className="empty-state"><div className="empty-icon">⌁</div><b>The queue is clear.</b><span>Be the first to submit your Roblox username!</span></div> :
              queue.map((item, index) => (
                <article className={`queue-row ${item.status === 'reviewing' ? 'is-reviewing' : ''}`} key={item.id}>
                  <div className="queue-number">{item.status === 'reviewing' ? '▶' : String(index + 1).padStart(2, '0')}</div>
                  <div className="avatar">{item.roblox_username.slice(0,1).toUpperCase()}</div>
                  <div className="player-info"><strong>{item.roblox_username}</strong><span>{item.status === 'reviewing' ? 'Being reviewed right now' : `Position #${index + 1}`}</span></div>
                  <span className={item.status === 'reviewing' ? 'status reviewing' : 'status waiting'}>{item.status === 'reviewing' ? 'REVIEWING' : 'WAITING'}</span>
                  {isAdmin && <div className="row-actions">
                    {item.status === 'waiting' && <button onClick={() => changeStatus(item.id, 'reviewing')}>Start</button>}
                    {item.status === 'waiting' && !item.skipped_at && <button onClick={() => moveToFront(item)}>Move to front</button>}
                    {item.status === 'reviewing' && <button onClick={() => changeStatus(item.id, 'completed')}>Done</button>}
                    <button className="danger-link" onClick={() => removeEntry(item.id)}>Remove</button>
                  </div>}
                </article>
              ))}
          </div>
          <aside className="side-card">
            <div className="side-glow">✦</div><p className="eyebrow">UP NEXT</p>
            <h3>{current ? current.roblox_username : waiting[0]?.roblox_username || 'Waiting for players'}</h3>
            <p className="muted">{current ? 'This game is being reviewed now.' : waiting.length ? 'Get ready — you could be next!' : 'Submit your username to claim your spot.'}</p>
            <div className="side-divider" />
            <div className="side-stat"><span>Players in line</span><b>{waiting.length}</b></div>
            <div className="side-stat"><span>Currently reviewing</span><b>{current ? '1' : '0'}</b></div>
          </aside>
        </div>
      </section>

      <section className="admin-section">
        {!isAdmin ? <details className="admin-login">
          <summary>Admin access</summary>
          <form onSubmit={login}>
            <label htmlFor="admin-email">ADMIN EMAIL</label><input id="admin-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Your admin email" required />
            <label htmlFor="admin-password">PASSWORD</label><input id="admin-password" type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password" required />
            <button className="primary-btn" disabled={loginBusy}>{loginBusy ? 'SIGNING IN…' : 'SIGN IN'}</button>
          </form>
        </details> : <div className="admin-panel">
          <div className="admin-head"><div><p className="eyebrow">CONTROL ROOM</p><h2>Admin dashboard</h2></div><button className="quiet-btn" onClick={logout}>Sign out</button></div>
          <div className="admin-controls">
            <button className="primary-btn" onClick={nextGame}>✓ FINISH CURRENT & START NEXT</button>
            <button className="quiet-btn" onClick={togglePaused}>{paused ? 'Resume submissions' : 'Pause submissions'}</button>
          </div>
          <div className="admin-tabs"><button className={adminTab==='queue'?'selected':''} onClick={()=>setAdminTab('queue')}>Active queue</button><button className={adminTab==='history'?'selected':''} onClick={()=>setAdminTab('history')}>Recent history</button></div>
          {adminTab === 'history' && <div className="history-list">{history.length ? history.map(item=><div className="history-row" key={item.id}><b>{item.roblox_username}</b><span>{item.status}</span><time>{new Date(item.created_at).toLocaleString()}</time></div>) : <p className="muted">No completed reviews yet.</p>}</div>}
          <p className="fine-print">Admin actions require your authenticated Supabase account. Pausing stops everyone from joining.</p>
        </div>}
      </section>
      <footer><span>GAME REVIEW LIVE</span><span>Built for the Roblox community.</span></footer>
    </main>
  );
}
