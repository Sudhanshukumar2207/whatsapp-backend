import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';
import multer from 'multer';
import { auth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendText, sendTemplate, sendMedia } from '../controllers/message.controller.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storageDirectory = path.resolve(__dirname, '../../storage');
const maxUploadMb = Number(process.env.MAX_UPLOAD_MB || 25);

const upload = multer({
  dest: storageDirectory,
  limits: { fileSize: maxUploadMb * 1024 * 1024 },
});

const router = Router();
router.use(auth);
router.post('/text', asyncHandler(sendText));
router.post('/template', asyncHandler(sendTemplate));
router.post('/media', upload.single('file'), asyncHandler(sendMedia));
export default router;
