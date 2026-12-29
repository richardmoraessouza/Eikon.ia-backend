import * as groupChatServices from '../services/group_chatServices.js';

export const getGroups = async (req, res) => {
    const limit = Number(req.query.limit ?? 10);
    const offset = Number(req.query.offset ?? 0);
    if (!Number.isInteger(limit) || limit < 1 || limit > 10
        || !Number.isInteger(offset) || offset < 0) {
        return res.status(400).json({ message: 'Invalid group pagination parameters' });
    }

    try {
        const groups = await groupChatServices.getGroupChatsService(
            req.user?.id ?? null,
            limit,
            offset
        );
        return res.status(200).json(groups);
    } catch (error) {
        console.error('Erro ao carregar grupos:', error);
        return res.status(500).json({ message: 'Error retrieving groups' });
    }
};

const getProfileGroupList = async (req, res, service) => {
    try {
        const groups = await service(req.params.userId, req.user?.id ?? null);
        return res.status(200).json(groups);
    } catch (error) {
        console.error('Erro ao carregar grupos do perfil:', error);
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        return res.status(500).json({ message: 'Error retrieving profile groups' });
    }
};

// Return groups created by a profile, excluding private groups for other viewers.
export const getCreatedGroupChatsByUser = (req, res) => (
    getProfileGroupList(req, res, groupChatServices.getCreatedGroupChatsByUserService)
);

// Return a profile's recent group conversations when privacy settings allow it.
export const getRecentGroupChatsByUser = (req, res) => (
    getProfileGroupList(req, res, groupChatServices.getRecentGroupChatsByUserService)
);

// Return group metadata after the router has authenticated the requester.
export const getGroupChat = async (req, res) => {
    try {
        const groupChat = await groupChatServices.getGroupChatByIdService(req.params.id, req.user.id);
        res.status(200).json(groupChat);
    } catch (error) {
        console.error('Erro ao buscar grupo:', error);

        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        res.status(500).json({ message: 'Error retrieving group chat' });
    }
};

// Return the authenticated user's accessible group conversation history.
export const getGroupChatMessages = async (req, res) => {
    try {
        const messages = await groupChatServices.getGroupChatMessagesService(req.params.id, req.user.id);
        res.status(200).json(messages);
    } catch (error) {
        console.error('Erro ao buscar mensagens do grupo:', error);
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        res.status(500).json({ message: 'Error retrieving group messages' });
    }
};

export const deleteGroupChatMessage = async (req, res) => {
    try {
        const result = await groupChatServices.deleteGroupChatMessageService(
            req.params.id,
            req.params.messageId,
            req.user.id
        );
        return res.status(200).json(result);
    } catch (error) {
        console.error('Erro ao excluir mensagem do grupo:', error);
        if (error.status) return res.status(error.status).json({ message: error.message });
        return res.status(500).json({ message: 'Error deleting group message' });
    }
};

export const clearGroupChatMessages = async (req, res) => {
    try {
        const result = await groupChatServices.clearGroupChatMessagesService(
            req.params.id,
            req.user.id
        );
        return res.status(200).json(result);
    } catch (error) {
        console.error('Erro ao limpar conversa do grupo:', error);
        if (error.status) return res.status(error.status).json({ message: error.message });
        return res.status(500).json({ message: 'Error clearing group conversation' });
    }
};

export const toggleGroupChatMessagePin = async (req, res) => {
    try {
        const message = await groupChatServices.toggleGroupChatMessagePinService(
            req.params.id,
            req.params.messageId,
            req.body?.isPinned,
            req.user.id
        );
        return res.status(200).json(message);
    } catch (error) {
        console.error('Erro ao fixar mensagem do grupo:', error);
        if (error.status) return res.status(error.status).json({ message: error.message });
        return res.status(500).json({ message: 'Error pinning group message' });
    }
};

export const saveGroupConversationTime = async (req, res) => {
    try {
        const record = await groupChatServices.saveGroupConversationTimeService(
            req.params.id,
            req.user.id,
            req.body?.seconds
        );
        return res.status(200).json({ success: true, total_seconds: record.total_seconds });
    } catch (error) {
        console.error('Erro ao salvar tempo do grupo:', error);
        if (error.status) return res.status(error.status).json({ message: error.message });
        return res.status(500).json({ message: 'Error saving group conversation time' });
    }
};

export const getGroupConversationTime = async (req, res) => {
    try {
        const record = await groupChatServices.getGroupConversationTimeService(
            req.params.id,
            req.user.id
        );
        return res.status(200).json(record);
    } catch (error) {
        console.error('Erro ao buscar tempo do grupo:', error);
        if (error.status) return res.status(error.status).json({ message: error.message });
        return res.status(500).json({ message: 'Error retrieving group conversation time' });
    }
};

// Send a user message and return the generated group-character replies.
export const sendGroupChatMessage = async (req, res) => {
    try {
        const result = await groupChatServices.sendGroupChatMessageService(
            req.params.id,
            req.user.id,
            req.body?.message,
            req.body?.reply_to_id ?? null
        );
        res.status(200).json(result);
    } catch (error) {
        console.error('Erro ao enviar mensagem para o grupo:', error);
        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        if (/API key|Gemini|No Gemini/i.test(error.message ?? '')) {
            return res.status(503).json({ message: 'AI service is currently unavailable.' });
        }
        res.status(500).json({ message: 'Error sending group message' });
    }
};

// Create a group and translate validation or database conflicts into HTTP responses.
export const createGroupChat = async (req, res) => {
    try {
        // The authenticated user ID is supplied by the verifyToken middleware.
        const groupChat = await groupChatServices.createGroupChatService(req.body, req.user?.id);
        res.status(201).json(groupChat);
    } catch (error) {
        console.error('Erro ao criar grupo:', error);

        if (error.status) {
            return res.status(error.status).json({ message: error.message });
        }
        if (error.code === '23503') {
            return res.status(400).json({ message: 'User or source character not found.' });
        }
        if (error.code === '23505') {
            return res.status(409).json({ message: 'A character with that name already exists in the group.' });
        }
        res.status(500).json({ message: 'Error creating group chat' });
    }
};

export const updateGroupChat = async (req, res) => {
    try {
        const groupChat = await groupChatServices.updateGroupChatService(
            req.params.id,
            req.body,
            req.user?.id
        );
        return res.status(200).json(groupChat);
    } catch (error) {
        console.error('Erro ao editar grupo:', error);
        if (error.status) return res.status(error.status).json({ message: error.message });
        if (error.code === '23503') {
            return res.status(400).json({ message: 'User or source character not found.' });
        }
        if (error.code === '23505') {
            return res.status(409).json({ message: 'A character with that name already exists in the group.' });
        }
        return res.status(500).json({ message: 'Error updating group chat' });
    }
};

export const updateGroupChatVisibility = async (req, res) => {
    try {
        const group = await groupChatServices.updateGroupChatVisibilityService(
            req.params.id,
            req.body?.is_private,
            req.user?.id
        );
        return res.status(200).json(group);
    } catch (error) {
        console.error('Erro ao alterar privacidade do grupo:', error);
        if (error.status) return res.status(error.status).json({ message: error.message });
        return res.status(500).json({ message: 'Error updating group visibility' });
    }
};

export const deleteGroupChat = async (req, res) => {
    try {
        await groupChatServices.deleteGroupChatService(req.params.id, req.user?.id);
        return res.status(204).end();
    } catch (error) {
        console.error('Erro ao excluir grupo:', error);
        if (error.status) return res.status(error.status).json({ message: error.message });
        return res.status(500).json({ message: 'Error deleting group chat' });
    }
};