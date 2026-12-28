import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    waId: { type: String, required: true, unique: true, index: true },
    lastMessage: { type: String, default: '' },
    lastMessageType: { type: String, default: 'text' },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    lastCustomerMessageAt: { type: Date },
    unreadCount: { type: Number, default: 0 },
    archived: { type: Boolean, default: false },
    pinned: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('Conversation', conversationSchema);
