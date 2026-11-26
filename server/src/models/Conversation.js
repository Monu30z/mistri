import mongoose from 'mongoose';

const { Schema } = mongoose;

// One conversation per pair of users. `key` is the two ids sorted, so (a,b) and (b,a) match.
export const convoKey = (a, b) => [String(a), String(b)].sort().join(':');

const conversationSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],
    lastMessage: { type: String, default: '' },
    lastSender: { type: Schema.Types.ObjectId, ref: 'User' },
    lastAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);
