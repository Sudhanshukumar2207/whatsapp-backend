import { listMessageTemplates } from '../services/whatsapp.service.js';

export async function listTemplates(req, res) {
  const templates = await listMessageTemplates();
  res.json({ templates });
}
