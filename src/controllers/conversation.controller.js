import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import Contact from '../models/Contact.js';
import { markMessageRead } from '../services/whatsapp.service.js';
import { serializeConversation } from '../services/conversation.service.js';
import { emitToUsers } from '../config/socket.js';

export async function listConversations(req, res) {
  const { search = '', archived = 'false' } = req.query;
  const contactIds = search
    ? await Contact.find({
        $or: [
          { name: { $regex: search, $options: 'i' } },
          { profileName: { $regex: search, $options: 'i' } },
          { phone: { $regex: search.replace(/[^0-9]/g, ''), $options: 'i' } },
        ],
      }).distinct('_id')
    : null;

  const query = { archived: archived === 'true' };
  if (contactIds) query.contact = { $in: contactIds };

  const conversations = await Conversation.find(query)
    .populate('contact')
    .sort({ pinned: -1, lastMessageAt: -1 })
    .limit(500);

  res.json({ conversations: conversations.map(serializeConversation) });
}

export async function getMessages(req, res) {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const before = req.query.before ? new Date(req.query.before) : null;
  const query = { conversation: req.params.id };
  if (before && !Number.isNaN(before.getTime())) query.timestamp = { $lt: before };

  const messages = await Message.find(query).sort({ timestamp: -1 }).limit(limit);
  res.json({ messages: messages.reverse(), hasMore: messages.length === limit });
}

export async function markConversationRead(req, res) {
  const conversation = await Conversation.findById(req.params.id).populate('contact');
  if (!conversation) return res.status(404).json({ message: 'Conversation not found' });

  const latestIncoming = await Message.findOne({ conversation: conversation._id, direction: 'incoming' }).sort({ timestamp: -1 });
  if (latestIncoming?.wamid) {
    try {
      await markMessageRead(latestIncoming.wamid);
    } catch (error) {
      console.error('Meta mark-read failed:', error.response?.data || error.message);
    }
  }

  conversation.unreadCount = 0;
  await conversation.save();
  const serialized = serializeConversation(conversation);
  emitToUsers('conversation:upsert', serialized);
  res.json({ conversation: serialized });
}

export async function updateConversation(req, res) {
  const allowed = ['archived', 'pinned'];
  const update = {};
  for (const key of allowed) {
    if (typeof req.body[key] === 'boolean') update[key] = req.body[key];
  }

  const conversation = await Conversation.findByIdAndUpdate(req.params.id, update, { new: true }).populate('contact');
  if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
  const serialized = serializeConversation(conversation);
  emitToUsers('conversation:upsert', serialized);
  res.json({ conversation: serialized });
}

export async function updateContact(req, res) {
  const allowed = ['name', 'notes', 'labels'];
  const update = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) update[key] = req.body[key];
  }

  const contact = await Contact.findByIdAndUpdate(req.params.contactId, update, { new: true });
  if (!contact) return res.status(404).json({ message: 'Contact not found' });
  res.json({ contact });
}
