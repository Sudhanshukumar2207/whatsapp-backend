import axios from 'axios';
import fs from 'fs';
import path from 'path';
import FormData from 'form-data';

const version = () => process.env.META_GRAPH_VERSION || 'v25.0';
const phoneNumberId = () => process.env.META_PHONE_NUMBER_ID;
const accessToken = () => process.env.META_ACCESS_TOKEN;

function ensureConfigured() {
  if (!phoneNumberId() || !accessToken()) {
    const error = new Error('Meta API is not configured. Add META_PHONE_NUMBER_ID and META_ACCESS_TOKEN.');
    error.status = 503;
    throw error;
  }
}

function graphUrl(pathname) {
  return `https://graph.facebook.com/${version()}/${pathname}`;
}

function authHeaders(extra = {}) {
  return { Authorization: `Bearer ${accessToken()}`, ...extra };
}

export async function sendTextMessage({ to, body, replyToWamid }) {
  ensureConfigured();
  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: true, body },
  };
  if (replyToWamid) payload.context = { message_id: replyToWamid };

  const { data } = await axios.post(graphUrl(`${phoneNumberId()}/messages`), payload, {
    headers: authHeaders({ 'Content-Type': 'application/json' }),
  });
  return data;
}

export async function sendTemplateMessage({ to, name, language = 'en_US', components = [] }) {
  ensureConfigured();
  const { data } = await axios.post(
    graphUrl(`${phoneNumberId()}/messages`),
    {
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: { name, language: { code: language }, components },
    },
    { headers: authHeaders({ 'Content-Type': 'application/json' }) }
  );
  return data;
}

export async function uploadMedia(filePath, mimeType) {
  ensureConfigured();
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mimeType);
  form.append('file', fs.createReadStream(filePath));

  const { data } = await axios.post(graphUrl(`${phoneNumberId()}/media`), form, {
    headers: authHeaders(form.getHeaders()),
    maxBodyLength: Infinity,
  });
  return data.id;
}

export async function sendMediaMessage({ to, type, mediaId, caption = '', filename = '' }) {
  ensureConfigured();
  const media = { id: mediaId };
  if (caption && ['image', 'video', 'document'].includes(type)) media.caption = caption;
  if (filename && type === 'document') media.filename = filename;

  const { data } = await axios.post(
    graphUrl(`${phoneNumberId()}/messages`),
    { messaging_product: 'whatsapp', to, type, [type]: media },
    { headers: authHeaders({ 'Content-Type': 'application/json' }) }
  );
  return data;
}

export async function markMessageRead(wamid) {
  ensureConfigured();
  const { data } = await axios.post(
    graphUrl(`${phoneNumberId()}/messages`),
    { messaging_product: 'whatsapp', status: 'read', message_id: wamid },
    { headers: authHeaders({ 'Content-Type': 'application/json' }) }
  );
  return data;
}

export async function listMessageTemplates() {
  ensureConfigured();
  if (!process.env.META_WABA_ID) {
    const error = new Error('META_WABA_ID is required to list templates');
    error.status = 503;
    throw error;
  }

  const { data } = await axios.get(graphUrl(`${process.env.META_WABA_ID}/message_templates`), {
    headers: authHeaders(),
    params: { fields: 'name,status,language,category,components', limit: 250 },
  });
  return data.data || [];
}

export async function downloadInboundMedia(mediaId, storageDirectory) {
  ensureConfigured();
  const infoResponse = await axios.get(graphUrl(mediaId), { headers: authHeaders() });
  const { url, mime_type: mimeType } = infoResponse.data;
  const extension = mimeToExtension(mimeType);
  const filename = `${mediaId}.${extension}`;
  const outputPath = path.join(storageDirectory, filename);

  const mediaResponse = await axios.get(url, {
    headers: authHeaders(),
    responseType: 'stream',
  });

  await new Promise((resolve, reject) => {
    const writer = fs.createWriteStream(outputPath);
    mediaResponse.data.pipe(writer);
    writer.on('finish', resolve);
    writer.on('error', reject);
  });

  return { filename, localUrl: `/media-files/${filename}`, mimeType };
}

function mimeToExtension(mimeType = '') {
  const clean = mimeType.split(';')[0].trim();
  const map = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'audio/ogg': 'ogg',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'application/pdf': 'pdf',
  };
  return map[clean] || clean.split('/')[1] || 'bin';
}
