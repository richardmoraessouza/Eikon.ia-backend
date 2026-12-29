import { Router } from 'express';
import { verifyToken } from '../../../config/middleware/verifyToken.js';
import { optionalVerifyToken } from '../../../config/middleware/optionalVerifyToken.js';
import { chatLimiter } from '../../../config/middleware/rateLimiter.js';
import {
    createGroupChat,
    getCreatedGroupChatsByUser,
    getGroupChat,
    getGroupChatMessages,
    getRecentGroupChatsByUser,
    sendGroupChatMessage,
    getGroups,
    updateGroupChat,
    updateGroupChatVisibility,
    deleteGroupChat,
    deleteGroupChatMessage,
    clearGroupChatMessages,
    toggleGroupChatMessagePin,
    saveGroupConversationTime,
    getGroupConversationTime,
} from '../controllers/group_chatController.js';

const router = Router();

// Group metadata and message endpoints use the group's numeric ID, separate from character chat routes.
router.post('/create_group_chat', verifyToken, createGroupChat);
router.put('/:id', verifyToken, updateGroupChat);
router.patch('/:id/visibility', verifyToken, updateGroupChatVisibility);
router.delete('/:id', verifyToken, deleteGroupChat);
router.get('/user/:userId/created', optionalVerifyToken, getCreatedGroupChatsByUser);
router.get('/user/:userId/recent', optionalVerifyToken, getRecentGroupChatsByUser);
router.get('/groups', optionalVerifyToken, getGroups);
router.get('/:id/messages', verifyToken, getGroupChatMessages);
router.post('/:id/messages', verifyToken, chatLimiter, sendGroupChatMessage);
router.delete('/:id/messages', verifyToken, clearGroupChatMessages);
router.delete('/:id/messages/:messageId', verifyToken, deleteGroupChatMessage);
router.patch('/:id/messages/:messageId/pin', verifyToken, toggleGroupChatMessagePin);
router.post('/:id/conversation-time', verifyToken, saveGroupConversationTime);
router.get('/:id/conversation-time', verifyToken, getGroupConversationTime);
router.get('/:id', verifyToken, getGroupChat);

export default router;