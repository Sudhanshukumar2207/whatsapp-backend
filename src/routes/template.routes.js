import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { listTemplates } from '../controllers/template.controller.js';

const router = Router();
router.get('/', auth, asyncHandler(listTemplates));
export default router;
