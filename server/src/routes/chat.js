import { Router } from 'express';
import User from '../models/User.js';
import Conversation, { convoKey } from '../models/Conversation.js';
import Message from '../models/Message.js';
import { ID_RE } from '../constants.js';
import { HttpError, asyncHandler } from '../middleware/error.js';
import { protect } from '../middleware/auth.js';

// REST part of the chat (history, inbox, unread badge). Live delivery happens in socket.js.
const router = Router();
router.use(protect);

const idParam = (req) => {
  if (!ID_RE.test(req.params.id)) throw new HttpError(404, 'User not found');
  return req.params.id;
};

router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const convos = await Conversation.find({ participants: req.user._id })
      .sort('-lastAt')
      .limit(50)
      .populate('participants', 'name role profession')
      .lean();

    const conversations = (
      await Promise.all(
        convos.map(async (c) => {
          const peer = c.participants.find((p) => p && !p._id.equals(req.user._id));
          if (!peer) return null;
          const unread = await Message.countDocuments({ conversation: c._id, recipient: req.user._id, readAt: null });
          return { id: c._id, peer, lastMessage: c.lastMessage, lastAt: c.lastAt, lastSender: c.lastSender, unread };
        })
      )
    ).filter(Boolean);
    res.json({ conversations });
  })
);

router.get(
  '/unread',
  asyncHandler(async (req, res) => {
    res.json({ count: await Message.countDocuments({ recipient: req.user._id, readAt: null }) });
  })
);

router.get(
  '/peer/:id',
  asyncHandler(async (req, res) => {
    const peer = await User.findById(idParam(req)).select('name role profession city');
    if (!peer || peer.role === req.user.role) throw new HttpError(404, 'You can only chat with workers or customers');
    res.json({ peer });
  })
);

// Message history with one person. Opening it marks their messages as read.
router.get(
  '/with/:id',
  asyncHandler(async (req, res) => {
    const peerId = idParam(req);
    const convo = await Conversation.findOne({ key: convoKey(req.user._id, peerId) }).lean();
    if (!convo) return res.json({ messages: [] });

    const latest = await Message.find({ conversation: convo._id }).sort('-createdAt').limit(100).lean();
    const unread = await Message.updateMany(
      { conversation: convo._id, recipient: req.user._id, readAt: null },
      { readAt: new Date() }
    );
    if (unread.modifiedCount) req.app.get('io')?.to(`user:${peerId}`).emit('messages:read', { by: String(req.user._id) });
    res.json({ messages: latest.reverse() });
  })
);

export default router;
