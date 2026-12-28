import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { auth } from '../middleware/auth.js';
import { login, me } from '../controllers/auth.controller.js';

const router = Router();
router.post('/login', asyncHandler(login));
router.get('/me', auth, asyncHandler(me));
export default router;
