import Contact from '../models/Contact.js';
import Conversation from '../models/Conversation.js';
import { normalizePhone } from '../utils/phone.js';

export async function ensureConversation({ waId, profileName = '' }) {
  const phone = normalizePhone(waId);
  if (!phone) {
    const error = new Error('A valid WhatsApp phone number is required');
    error.status = 400;
    throw error;
  }

  const contact = await Contact.findOneAndUpdate(
    { waId: phone },
    {
      $setOnInsert: { phone, waId: phone },
      ...(profileName ? { $set: { profileName } } : {}),
    },
    { new: true, upsert: true }
  );

  const conversation = await Conversation.findOneAndUpdate(
    { waId: phone },
    { $setOnInsert: { contact: contact._id, waId: phone, lastMessageAt: new Date(0) } },
    { new: true, upsert: true }
  ).populate('contact');

  return { contact, conversation };
}

export function serializeConversation(conversation) {
  const data = conversation.toObject ? conversation.toObject() : conversation;
  const lastCustomer = data.lastCustomerMessageAt ? new Date(data.lastCustomerMessageAt).getTime() : 0;
  return {
    ...data,
    serviceWindowOpen: Boolean(lastCustomer && Date.now() - lastCustomer < 24 * 60 * 60 * 1000),
  };
}
