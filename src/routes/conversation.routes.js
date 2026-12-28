import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listConversations,
  getMessages,
  markConversationRead,
  updateConversation,
  updateContact,
} from '../controllers/conversation.controller.js';

const router = Router();
router.use(auth);
router.get('/', asyncHandler(listConversations));
router.get('/:id/messages', asyncHandler(getMessages));
router.patch('/:id/read', asyncHandler(markConversationRead));
router.patch('/:id', asyncHandler(updateConversation));
router.patch('/contacts/:contactId', asyncHandler(updateContact));
export default router;
