import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Avatar from '../components/Avatar.jsx';
import { timeOnly } from '../lib/format.js';

/**
 * Live chat. History comes from REST, new messages arrive over the WebSocket.
 * We do not add a message locally when you send it; the server saves it and echoes it back,
 * so what you see is always what was really delivered and stored.
 */
export default function Chat() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, online, addOnline, refreshUnread } = useSocket();
  const toast = useToast();

  const [convos, setConvos] = useState([]);
  const [peer, setPeer] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);
  const typingOff = useRef(0);
  const idle = useRef(0);
  const lastTypingEmit = useRef(0);

  const loadConvos = useCallback(() => api('/chat/conversations').then((d) => setConvos(d.conversations)).catch(() => {}), []);
  useEffect(() => { loadConvos(); }, [loadConvos]);

  const loadThread = useCallback(async () => {
    if (!userId) { setPeer(null); setMessages([]); return; }
    setLoading(true);
    try {
      const [p, m] = await Promise.all([api(`/chat/peer/${userId}`), api(`/chat/with/${userId}`)]);
      setPeer(p.peer);
      setMessages(m.messages);
      refreshUnread();
      loadConvos();
    } catch (e) {
      toast(e.message, 'error');
      navigate('/chat', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [userId, navigate, toast, refreshUnread, loadConvos]);

  useEffect(() => { setTyping(false); loadThread(); }, [loadThread]);

  useEffect(() => {
    if (socket && userId) socket.emit('presence:query', [userId], (ids) => addOnline(ids || []));
  }, [socket, userId, addOnline]);

  useEffect(() => {
    if (!socket) return undefined;
    const onMessage = (m) => {
      const mine = m.sender === user._id;
      if ((mine ? m.recipient : m.sender) === userId) {
        setMessages((prev) => (prev.some((x) => x._id === m._id) ? prev : [...prev, m]));
        if (!mine) {
          setTyping(false);
          socket.emit('message:read', { from: userId }, () => refreshUnread());
        }
      }
      loadConvos();
    };
    const onTyping = ({ from, typing: t }) => {
      if (from !== userId) return;
      setTyping(t);
      clearTimeout(typingOff.current);
      if (t) typingOff.current = setTimeout(() => setTyping(false), 4000);
    };
    const onRead = ({ by }) => {
      if (by === userId) setMessages((prev) => prev.map((x) => (x.sender === user._id && !x.readAt ? { ...x, readAt: new Date().toISOString() } : x)));
    };
    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    socket.on('messages:read', onRead);
    socket.on('connect', loadThread); // catch up on anything missed while offline
    return () => {
      socket.off('message:new', onMessage);
      socket.off('typing', onTyping);
      socket.off('messages:read', onRead);
      socket.off('connect', loadThread);
    };
  }, [socket, userId, user._id, loadThread, loadConvos, refreshUnread]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, typing, peer]);

  const send = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || !socket) return;
    socket.emit('message:send', { to: userId, text: t }, (res) => {
      if (!res?.ok) toast(res?.error || 'Message not sent', 'error');
    });
    socket.emit('typing', { to: userId, typing: false });
    setText('');
  };

  const onType = (e) => {
    setText(e.target.value);
    const now = Date.now();
    if (now - lastTypingEmit.current > 1500) {
      lastTypingEmit.current = now;
      socket?.emit('typing', { to: userId, typing: true });
    }
    clearTimeout(idle.current);
    idle.current = setTimeout(() => socket?.emit('typing', { to: userId, typing: false }), 1800);
  };

  const lastMine = [...messages].reverse().find((m) => m.sender === user._id);
  const peerOnline = peer && online.has(peer._id);

  return (
    <div className="container chat-wrap">
      <div className={`chat ${userId ? 'has-thread' : ''}`}>
        <aside className="chat-list" aria-label="Conversations">
          <h1>Messages</h1>
          {!convos.length && (
            <p className="muted small pad">
              {user.role === 'customer'
                ? 'No chats yet. Open a worker profile and choose Message to start one.'
                : 'No chats yet. Customers can message you from your profile, and you can reply from your job requests.'}
            </p>
          )}
          {convos.map((c) => (
            <Link key={c.id} to={`/chat/${c.peer._id}`} className={`convo ${c.peer._id === userId ? 'active' : ''}`}>
              <Avatar name={c.peer.name} size={42} />
              <span className="convo-text">
                <strong>{c.peer.name}</strong>
                <span>{c.lastSender === user._id ? 'You: ' : ''}{c.lastMessage}</span>
              </span>
              {c.unread > 0 && <span className="badge" aria-label={`${c.unread} unread`}>{c.unread}</span>}
            </Link>
          ))}
        </aside>

        <section className="chat-thread" aria-label="Conversation">
          {!userId && <div className="chat-empty"><p>Pick a conversation to start chatting.</p></div>}
          {userId && (
            <>
              <header className="thread-head">
                <Link to="/chat" className="chat-back" aria-label="Back to conversations">Back</Link>
                {peer && <Avatar name={peer.name} size={40} />}
                <div>
                  <strong>{peer?.name || 'Loading…'}</strong>
                  <span className={`presence ${peerOnline ? 'on' : ''}`}>
                    {peer?.profession ? `${peer.profession} · ` : ''}{peerOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
              </header>
              <div className="messages" ref={listRef} aria-live="polite">
                {loading && !messages.length && <p className="muted center">Loading messages…</p>}
                {!loading && !messages.length && peer && <p className="muted center">Say hello to {peer.name.split(' ')[0]}. Share the job details and the best time to visit.</p>}
                {messages.map((m) => (
                  <div key={m._id} className={`bubble ${m.sender === user._id ? 'mine' : 'theirs'}`}>
                    <p>{m.text}</p>
                    <time dateTime={m.createdAt}>{timeOnly(m.createdAt)}</time>
                  </div>
                ))}
                {typing && <div className="bubble theirs typing" aria-label="Typing"><span /><span /><span /></div>}
                {lastMine?.readAt && <p className="seen">Seen</p>}
              </div>
              <form className="composer" onSubmit={send}>
                <input value={text} onChange={onType} maxLength={2000} placeholder="Type a message" aria-label="Message" autoComplete="off" />
                <button className="btn btn-primary" disabled={!text.trim()}>Send</button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
