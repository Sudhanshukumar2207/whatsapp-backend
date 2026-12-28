import crypto from 'crypto';
import { processWebhookPayload } from '../services/webhook.service.js';

export function verifyWebhook(req, res) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.META_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
}

export function receiveWebhook(req, res) {
  if (!isValidSignature(req)) return res.status(401).json({ message: 'Invalid webhook signature' });
  res.sendStatus(200);

  processWebhookPayload(req.body).catch((error) => {
    console.error('Webhook processing failed:', error.response?.data || error.stack || error.message);
  });
}

function isValidSignature(req) {
  const secret = process.env.META_APP_SECRET;
  if (!secret) return true;
  const signature = req.headers['x-hub-signature-256'];
  if (!signature || !req.rawBody) return false;

  const expected = `sha256=${crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex')}`;
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
