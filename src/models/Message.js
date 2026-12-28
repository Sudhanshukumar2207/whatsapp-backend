import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    contact: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
    wamid: { type: String, unique: true, sparse: true, index: true },
    direction: { type: String, enum: ['incoming', 'outgoing'], required: true },
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'audio', 'document', 'sticker', 'location', 'contacts', 'interactive', 'button', 'reaction', 'template', 'unknown'],
      default: 'unknown',
    },
    text: { type: String, default: '' },
    status: { type: String, enum: ['received', 'queued', 'sent', 'delivered', 'read', 'failed'], default: 'received' },
    timestamp: { type: Date, default: Date.now, index: true },
    replyToWamid: { type: String, default: '' },
    media: {
      id: String,
      mimeType: String,
      sha256: String,
      caption: String,
      filename: String,
      localUrl: String,
    },
    location: {
      latitude: Number,
      longitude: Number,
      name: String,
      address: String,
    },
    contacts: { type: mongoose.Schema.Types.Mixed },
    interactive: { type: mongoose.Schema.Types.Mixed },
    template: { type: mongoose.Schema.Types.Mixed },
    error: { type: mongoose.Schema.Types.Mixed },
    raw: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

export default mongoose.model('Message', messageSchema);
