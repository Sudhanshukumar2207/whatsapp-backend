import path from 'path';
import { fileURLToPath } from 'url';
import Contact from '../models/Contact.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import { emitToUsers } from '../config/socket.js';
import { downloadInboundMedia } from './whatsapp.service.js';
import { serializeConversation } from './conversation.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storageDirectory = path.resolve(__dirname, '../../storage');

export async function processWebhookPayload(payload) {
  const entries = payload?.entry || [];

  for (const entry of entries) {
    for (const change of entry.changes || []) {
      if (change.field !== 'messages') continue;
      const value = change.value || {};

      for (const message of value.messages || []) {
        await processIncomingMessage(message, value.contacts?.[0]);
      }

      for (const status of value.statuses || []) {
        await processStatus(status);
      }
    }
  }
}

async function processIncomingMessage(raw, webhookContact) {
  if (!raw?.id || !raw?.from) return;
  const duplicate = await Message.exists({ wamid: raw.id });
  if (duplicate) return;

  const waId = String(raw.from);
  const profileName = webhookContact?.profile?.name || '';
  const contact = await Contact.findOneAndUpdate(
    { waId },
    {
      $setOnInsert: { waId, phone: waId },
      ...(profileName ? { $set: { profileName } } : {}),
    },
    { upsert: true, new: true }
  );

  const preview = getPreview(raw);
  let conversation = await Conversation.findOneAndUpdate(
    { waId },
    {
      $setOnInsert: { contact: contact._id, waId },
      $set: {
        lastMessage: preview,
        lastMessageType: raw.type || 'unknown',
        lastMessageAt: new Date(Number(raw.timestamp || Date.now() / 1000) * 1000),
        lastCustomerMessageAt: new Date(Number(raw.timestamp || Date.now() / 1000) * 1000),
        archived: false,
      },
      $inc: { unreadCount: 1 },
    },
    { upsert: true, new: true }
  ).populate('contact');

  const messageData = mapIncomingMessage(raw, conversation._id, contact._id);
  let message = await Message.create(messageData);

  const mediaPayload = raw[raw.type];
  if (mediaPayload?.id && ['image', 'video', 'audio', 'document', 'sticker'].includes(raw.type)) {
    try {
      const downloaded = await downloadInboundMedia(mediaPayload.id, storageDirectory);
      const existingMedia = message.media?.toObject?.() || message.media || {};
      message.set('media', {
        ...existingMedia,
        ...downloaded,
        filename: mediaPayload.filename || downloaded.filename,
      });
      await message.save();
    } catch (error) {
      console.error('Inbound media download failed:', error.response?.data || error.message);
    }
  }

  emitToUsers('message:new', message.toObject());
  emitToUsers('conversation:upsert', serializeConversation(conversation));

}

async function processStatus(status) {
  if (!status?.id || !status?.status) return;
  const update = { status: status.status };
  if (status.errors) update.error = status.errors;

  const message = await Message.findOneAndUpdate({ wamid: status.id }, update, { new: true });
  if (!message) return;
  emitToUsers('message:status', {
    messageId: message._id.toString(),
    wamid: message.wamid,
    status: message.status,
    error: message.error,
  });
}

function mapIncomingMessage(raw, conversationId, contactId) {
  const type = normalizeType(raw.type);
  const data = {
    conversation: conversationId,
    contact: contactId,
    wamid: raw.id,
    direction: 'incoming',
    type,
    status: 'received',
    timestamp: new Date(Number(raw.timestamp || Date.now() / 1000) * 1000),
    replyToWamid: raw.context?.id || '',
    raw,
  };

  if (type === 'text') data.text = raw.text?.body || '';
  if (['image', 'video', 'audio', 'document', 'sticker'].includes(type)) {
    const media = raw[type] || {};
    data.text = media.caption || media.filename || '';
    data.media = {
      id: media.id,
      mimeType: media.mime_type,
      sha256: media.sha256,
      caption: media.caption,
      filename: media.filename,
    };
  }
  if (type === 'location') data.location = raw.location;
  if (type === 'contacts') data.contacts = raw.contacts;
  if (type === 'interactive') {
    data.interactive = raw.interactive;
    data.text = raw.interactive?.button_reply?.title || raw.interactive?.list_reply?.title || 'Interactive reply';
  }
  if (type === 'button') data.text = raw.button?.text || raw.button?.payload || 'Button reply';
  if (type === 'reaction') data.text = raw.reaction?.emoji || 'Reaction';

  return data;
}

function normalizeType(type) {
  const supported = ['text', 'image', 'video', 'audio', 'document', 'sticker', 'location', 'contacts', 'interactive', 'button', 'reaction'];
  return supported.includes(type) ? type : 'unknown';
}

function getPreview(raw) {
  switch (raw.type) {
    case 'text': return raw.text?.body || 'Message';
    case 'image': return raw.image?.caption || '📷 Image';
    case 'video': return raw.video?.caption || '🎥 Video';
    case 'audio': return '🎵 Audio';
    case 'document': return raw.document?.filename || '📄 Document';
    case 'sticker': return 'Sticker';
    case 'location': return raw.location?.name || '📍 Location';
    case 'contacts': return '👤 Contact';
    case 'interactive': return raw.interactive?.button_reply?.title || raw.interactive?.list_reply?.title || 'Interactive reply';
    case 'button': return raw.button?.text || 'Button reply';
    case 'reaction': return raw.reaction?.emoji || 'Reaction';
    default: return 'Unsupported message';
  }
}
