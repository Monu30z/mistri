import { Server } from 'socket.io';
import User from './models/User.js';
import Conversation, { convoKey } from './models/Conversation.js';
import Message from './models/Message.js';
import { verifyToken } from './middleware/auth.js';
import { ID_RE } from './constants.js';

/**
 * Live chat over WebSockets (Socket.IO).
 *
 * Client -> server events                         Server -> client events
 *   message:send {to, text}  (ack {ok,error})       message:new  {message}      (to sender + recipient)
 *   message:read {from}      (ack {ok})             messages:read {by}          (your messages were seen)
 *   typing {to, typing}                             typing {from, typing}
 *   presence:query [userIds] (ack [onlineIds])      presence {userId, online}   (only to chat partners)
 *                                                   booking:update {...}        (sent from the REST routes)
 *
 * Every socket joins a private room `user:<id>`, so a user with 3 open tabs gets the message on all of them.
 * Messages are saved to MongoDB first, then pushed, so history always matches what was delivered.
 */

// Plain object on purpose: Mongo ObjectIds contain binary buffers and Socket.IO would send them as binary.
const serialize = (m) => ({
  _id: String(m._id),
  conversation: String(m.conversation),
  sender: String(m.sender),
  recipient: String(m.recipient),
  text: m.text,
  readAt: null,
  createdAt: m.createdAt.toISOString(),
});

export function initSocket(server) {
  const origins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim());
  const io = new Server(server, {
    cors: { origin: origins, credentials: true },
    maxHttpBufferSize: 1e5, // 100 KB is plenty for text
  });

  const online = new Map(); // userId -> number of open sockets

  io.use(async (socket, next) => {
    try {
      const { id } = verifyToken(socket.handshake.auth?.token);
      const user = await User.findById(id).select('name role');
      if (!user) throw new Error('no user');
      socket.data.user = { id: String(user._id), name: user.name, role: user.role };
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  async function announce(uid, isOnline) {
    try {
      const convos = await Conversation.find({ participants: uid }).select('participants').lean();
      const partners = new Set(convos.flatMap((c) => c.participants.map(String)).filter((p) => p !== uid));
      partners.forEach((p) => io.to(`user:${p}`).emit('presence', { userId: uid, online: isOnline }));
    } catch (err) {
      console.error('presence error', err.message);
    }
  }

  io.on('connection', (socket) => {
    const me = socket.data.user;
    socket.join(`user:${me.id}`);

    const count = (online.get(me.id) || 0) + 1;
    online.set(me.id, count);
    if (count === 1) announce(me.id, true);

    // Simple flood guard: 20 messages per 10 seconds per socket
    const stamps = [];
    const allowed = () => {
      const now = Date.now();
      while (stamps.length && now - stamps[0] > 10_000) stamps.shift();
      if (stamps.length >= 20) return false;
      stamps.push(now);
      return true;
    };

    socket.on('message:send', async (payload, ack = () => {}) => {
      try {
        if (!allowed()) return ack({ ok: false, error: 'You are sending messages too fast. Wait a moment.' });
        const to = String(payload?.to || '');
        const text = String(payload?.text ?? '').trim();
        if (!ID_RE.test(to) || to === me.id) return ack({ ok: false, error: 'Message could not be sent.' });
        if (!text || text.length > 2000) return ack({ ok: false, error: 'Messages must be 1 to 2000 characters.' });

        const peer = await User.findById(to).select('role');
        if (!peer || peer.role === me.role) return ack({ ok: false, error: 'You can only chat with workers or customers.' });

        const convo = await Conversation.findOneAndUpdate(
          { key: convoKey(me.id, to) },
          { $set: { participants: [me.id, to], lastMessage: text.slice(0, 120), lastSender: me.id, lastAt: new Date() } },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        const msg = await Message.create({ conversation: convo._id, sender: me.id, recipient: to, text });
        io.to(`user:${to}`).to(`user:${me.id}`).emit('message:new', serialize(msg));
        ack({ ok: true });
      } catch (err) {
        console.error('message:send failed', err.message);
        ack({ ok: false, error: 'Message could not be sent. Try again.' });
      }
    });

    socket.on('message:read', async (payload, ack = () => {}) => {
      try {
        const from = String(payload?.from || '');
        if (!ID_RE.test(from)) return ack({ ok: false });
        await Message.updateMany({ sender: from, recipient: me.id, readAt: null }, { readAt: new Date() });
        io.to(`user:${from}`).emit('messages:read', { by: me.id });
        ack({ ok: true });
      } catch {
        ack({ ok: false });
      }
    });

    socket.on('typing', (payload) => {
      const to = String(payload?.to || '');
      if (ID_RE.test(to)) io.to(`user:${to}`).emit('typing', { from: me.id, typing: Boolean(payload?.typing) });
    });

    socket.on('presence:query', (ids, ack = () => {}) => {
      ack(Array.isArray(ids) ? ids.map(String).filter((id) => online.has(id)).slice(0, 50) : []);
    });

    socket.on('disconnect', () => {
      const left = (online.get(me.id) || 1) - 1;
      if (left <= 0) {
        online.delete(me.id);
        announce(me.id, false);
      } else {
        online.set(me.id, left);
      }
    });
  });

  return io;
}
