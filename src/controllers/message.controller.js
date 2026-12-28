import fs from 'fs/promises';
import Message from '../models/Message.js';
import Conversation from '../models/Conversation.js';
import { ensureConversation, serializeConversation } from '../services/conversation.service.js';
import { sendTextMessage, sendTemplateMessage, sendMediaMessage, uploadMedia } from '../services/whatsapp.service.js';
import { emitToUsers } from '../config/socket.js';

export async function sendText(req, res) {
  const { to, text, replyToWamid = '' } = req.body;
  if (!text?.trim()) return res.status(400).json({ message: 'Text is required' });

  const { contact, conversation } = await ensureConversation({ waId: to });
  const meta = await sendTextMessage({ to: conversation.waId, body: text.trim(), replyToWamid });
  const wamid = meta.messages?.[0]?.id;

  const message = await Message.create({
    conversation: conversation._id,
    contact: contact._id,
    wamid,
    direction: 'outgoing',
    type: 'text',
    text: text.trim(),
    status: 'sent',
    timestamp: new Date(),
    replyToWamid,
    raw: meta,
  });

  await updateConversationAfterSend(conversation._id, text.trim(), 'text');
  const populated = await Conversation.findById(conversation._id).populate('contact');
  emitToUsers('message:new', message.toObject());
  emitToUsers('conversation:upsert', serializeConversation(populated));
  res.status(201).json({ message, meta });
}

export async function sendTemplate(req, res) {
  const { to, name, language = 'en_US', components = [] } = req.body;
  if (!name) return res.status(400).json({ message: 'Template name is required' });

  const { contact, conversation } = await ensureConversation({ waId: to });
  const meta = await sendTemplateMessage({ to: conversation.waId, name, language, components });
  const wamid = meta.messages?.[0]?.id;
  const preview = `Template: ${name}`;

  const message = await Message.create({
    conversation: conversation._id,
    contact: contact._id,
    wamid,
    direction: 'outgoing',
    type: 'template',
    text: preview,
    template: { name, language, components },
    status: 'sent',
    timestamp: new Date(),
    raw: meta,
  });

  await updateConversationAfterSend(conversation._id, preview, 'template');
  const populated = await Conversation.findById(conversation._id).populate('contact');
  emitToUsers('message:new', message.toObject());
  emitToUsers('conversation:upsert', serializeConversation(populated));
  res.status(201).json({ message, meta });
}

export async function sendMedia(req, res) {
  if (!req.file) return res.status(400).json({ message: 'File is required' });
  const { to, caption = '' } = req.body;
  const type = mediaTypeFromMime(req.file.mimetype);
  if (!type) {
    await fs.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ message: `Unsupported media type: ${req.file.mimetype}` });
  }

  try {
    const { contact, conversation } = await ensureConversation({ waId: to });
    const mediaId = await uploadMedia(req.file.path, req.file.mimetype);
    const meta = await sendMediaMessage({
      to: conversation.waId,
      type,
      mediaId,
      caption,
      filename: req.file.originalname,
    });
    const wamid = meta.messages?.[0]?.id;
    const localUrl = `/media-files/${req.file.filename}`;
    const preview = caption || mediaPreview(type, req.file.originalname);

    const message = await Message.create({
      conversation: conversation._id,
      contact: contact._id,
      wamid,
      direction: 'outgoing',
      type,
      text: caption,
      status: 'sent',
      timestamp: new Date(),
      media: {
        id: mediaId,
        mimeType: req.file.mimetype,
        caption,
        filename: req.file.originalname,
        localUrl,
      },
      raw: meta,
    });

    await updateConversationAfterSend(conversation._id, preview, type);
    const populated = await Conversation.findById(conversation._id).populate('contact');
    emitToUsers('message:new', message.toObject());
    emitToUsers('conversation:upsert', serializeConversation(populated));
    res.status(201).json({ message, meta });
  } catch (error) {
    await fs.unlink(req.file.path).catch(() => {});
    throw error;
  }
}

async function updateConversationAfterSend(id, preview, type) {
  await Conversation.findByIdAndUpdate(id, {
    lastMessage: preview,
    lastMessageType: type,
    lastMessageAt: new Date(),
    archived: false,
  });
}

function mediaTypeFromMime(mime = '') {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime === 'application/pdf' || mime.includes('document') || mime.includes('sheet') || mime.includes('presentation') || mime.startsWith('text/')) return 'document';
  return null;
}

function mediaPreview(type, filename) {
  const icons = { image: '📷 Image', video: '🎥 Video', audio: '🎵 Audio', document: `📄 ${filename || 'Document'}` };
  return icons[type] || filename || 'Media';
}
