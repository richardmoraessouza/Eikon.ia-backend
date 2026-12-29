import * as groupChatRepository from '../repositories/group_chatRepository.js';
import { findDataCharacterByPublicId } from '../../characters/repositories/characterRepository.js';
import { generateContent } from '../../chat/utils/geminiClient.js';

const MAX_CHARACTERS = 3;
const CHARACTER_EXCHANGE_CHANCE = 0.3;
const MAX_SESSION_SECONDS = 8 * 60 * 60;
const MIN_SESSION_SECONDS = 5;
const CHARACTER_FIELD_LIMITS = {
    gender: 50,
    description: 300,
    bio: 500,
    personality: 500,
    backstory: 1000,
    rules: 500,
};

const httpError = (status, message) => {
    const error = new Error(message);
    error.status = status;
    return error;
};

const normalizeGroupIdentifier = (id) => {
    const identifier = String(id ?? '').trim();
    if (/^\d+$/.test(identifier)) {
        const numericId = Number(identifier);
        if (Number.isInteger(numericId) && numericId > 0) return identifier;
    } else if (/^[A-Za-z0-9_-]{21}$/.test(identifier)) {
        return identifier;
    }

    throw httpError(400, 'Invalid group ID.');
};

const toTagArray = (tags) => {
    if (Array.isArray(tags)) {
        return tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10);
    }
    if (typeof tags === 'string') {
        return tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10);
    }
    return [];
};

const clean = (value, max) => String(value ?? '').trim().slice(0, max) || null;

// Validate the group ID, load its data, and hide private groups from non-owners.
export const getGroupChatByIdService = async (id, userId) => {
    const identifier = normalizeGroupIdentifier(id);
    const group = await groupChatRepository.getGroupChatByIdentifier(identifier);
    if (!group || (group.is_private && Number(group.create_user) !== Number(userId))) {
        throw httpError(404, 'Group not found.');
    }

    return group;
};

const normalizeProfileUserIds = (userId, viewerId) => {
    const normalizedUserId = Number(userId);
    const normalizedViewerId = Number(viewerId);
    if (!Number.isInteger(normalizedUserId) || normalizedUserId < 1) {
        throw httpError(400, 'Invalid user ID.');
    }

    return {
        userId: normalizedUserId,
        viewerId: Number.isInteger(normalizedViewerId) && normalizedViewerId > 0
            ? normalizedViewerId
            : null,
    };
};

export const getGroupChatsService = async (viewerId, limit, offset) => {
    const groups = await groupChatRepository.getGroupChats(viewerId, limit, offset);
    return groups;
}

// Enforce profile visibility rules before returning groups created by the profile owner.
export const getCreatedGroupChatsByUserService = async (userId, viewerId) => {
    const ids = normalizeProfileUserIds(userId, viewerId);
    return groupChatRepository.getCreatedGroupChatsByUser(ids.userId, ids.viewerId);
};

// Enforce recent-activity privacy before returning the profile's group conversations.
export const getRecentGroupChatsByUserService = async (userId, viewerId) => {
    const ids = normalizeProfileUserIds(userId, viewerId);
    return groupChatRepository.getRecentGroupChatsByUser(ids.userId, ids.viewerId);
};

// Authorize access before returning messages from the group's own history.
export const getGroupChatMessagesService = async (id, userId) => {
    const group = await getGroupChatByIdService(id, userId);
    return groupChatRepository.getGroupChatMessages(group.id);
};

export const deleteGroupChatMessageService = async (id, messageId, userId) => {
    const group = await getGroupChatByIdService(id, userId);
    const normalizedMessageId = Number(messageId);
    if (!Number.isInteger(normalizedMessageId) || normalizedMessageId < 1) {
        throw httpError(400, 'Invalid message ID.');
    }

    const deleted = await groupChatRepository.deleteGroupChatMessage(
        group.id,
        normalizedMessageId,
        Number(userId)
    );
    if (!deleted) throw httpError(404, 'Message not found.');

    return { success: true, message: 'Message deleted.' };
};

export const toggleGroupChatMessagePinService = async (
    id,
    messageId,
    isPinned,
    userId
) => {
    const group = await getGroupChatByIdService(id, userId);
    const normalizedMessageId = Number(messageId);
    if (!Number.isInteger(normalizedMessageId) || normalizedMessageId < 1) {
        throw httpError(400, 'Invalid message ID.');
    }
    if (typeof isPinned !== 'boolean') {
        throw httpError(400, 'Pinned state must be true or false.');
    }

    const updated = await groupChatRepository.toggleGroupChatMessagePin(
        group.id,
        normalizedMessageId,
        Number(userId),
        isPinned
    );
    if (!updated) throw httpError(404, 'Message not found.');

    return updated;
};

export const saveGroupConversationTimeService = async (id, userId, seconds) => {
    const group = await getGroupChatByIdService(id, userId);
    const normalizedSeconds = Number(seconds);
    if (!Number.isFinite(normalizedSeconds) || normalizedSeconds < MIN_SESSION_SECONDS) {
        return { total_seconds: 0 };
    }

    return groupChatRepository.addGroupConversationTime(
        Number(userId),
        group.id,
        Math.min(Math.floor(normalizedSeconds), MAX_SESSION_SECONDS)
    );
};

export const getGroupConversationTimeService = async (id, userId) => {
    const group = await getGroupChatByIdService(id, userId);
    return groupChatRepository.getGroupConversationTime(Number(userId), group.id);
};

const shouldStartCharacterExchange = (characterCount, random = Math.random) =>
    characterCount > 1 && random() < CHARACTER_EXCHANGE_CHANCE;

const getCharacterReplyToId = (
    interCharacterExchange,
    replyIndex,
    previousModelMessageId,
    userMessageId
) => interCharacterExchange && replyIndex > 0
    ? previousModelMessageId
    : userMessageId;

// Give Gemini a fixed roster and clear turn-taking rules for a coherent group scene.
const createGroupPrompt = (group, interCharacterExchange = false) => {
    const characters = Array.isArray(group.personagens) ? group.personagens : [];
    const characterDescriptions = characters.map((character) => {
        const details = [
            character.gender ? `Gender: ${character.gender}` : null,
            character.description ? `Description: ${character.description}` : null,
            character.bio ? `Bio: ${character.bio}` : null,
            character.personality ? `Personality: ${character.personality}` : null,
            character.backstory ? `Backstory: ${character.backstory}` : null,
            character.rules ? `Specific rules: ${character.rules}` : null,
        ].filter(Boolean).join('. ');
        return `- Exact name: ${character.name}${details ? ` | ${details}` : ''}`;
    }).join('\n');

    return [
        `You lead the group conversation "${group.name_group}" and portray only the characters configured below.`,
        group.describe_group ? `Description: ${group.describe_group}` : '',
        group.style_group ? `Conversation style: ${group.style_group}` : '',
        Array.isArray(group.tags_group) && group.tags_group.length
            ? `Group themes: ${group.tags_group.join(', ')}`
            : '',
        'Characters in the group:',
        characterDescriptions,
        'Rules for portraying the cast and leading the conversation:',
        '- Each character keeps their own description, bio, personality, backstory, way of speaking, opinions, and knowledge. Never mix two personalities.',
        '- Choose who responds based on what the person said, the characters’ traits, and the history; do not always use the first character or rotate mechanically.',
        '- If the person calls a character by name or asks a question clearly directed to them, that character should respond.',
        '- Characters can talk to one another, react to what someone said, disagree, collaborate, ask questions, and continue events already started without losing focus on the person.',
        interCharacterExchange
            ? '- For this turn, create a short exchange between two different characters: the first responds to the user, then the second directly reacts to or answers the first character. The second must not just give a separate reply to the user. Only these two characters should speak.'
            : '- For this turn, have a character respond to the user. Another character may join only with an independently useful reaction; do not make the characters converse with one another.',
        '- Never put another character’s name or dialogue inside the current character’s message. Give each speaker a separate block joined with ||.',
        '- Preserve continuity: do not restart the scene, contradict established facts, or claim a character did something that did not appear in the conversation.',
        '- Use each character’s description, bio, personality, backstory, and specific rules as references; the group style defines the pace and overall form of the conversation.',
        '- Respond in the language used by the person. Do not create characters, names, narrators, or dialogue attributed to anyone outside the list.',
        'Required response format (with no introduction or conclusion outside the dialogue):',
        '[NOME EXATO DO PERSONAGEM]: fala ou ação natural do personagem',
        'For more than one line of dialogue, separate each block with ||, repeating the format and exact name. Do not write multiple lines without identification.',
    ].filter(Boolean).join('\n');
};

const normalizeCharacterName = (name) => String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR');

// Accept only replies attributed to configured members; never mislabel unknown output as the first character.
const parseGroupReplies = (response, characters) => {
    const validNames = new Map(characters.map((character) => [
        normalizeCharacterName(character.name),
        String(character.name),
    ]));
    const chunks = response
        .replace(/\s*(\[[^\]]+\]\s*:)/g, '\n$1')
        .split(/\s*\|\|\s*|\r?\n(?=\s*(?:[-*]\s*)?\[[^\]]+\]\s*:)/)
        .map((chunk) => chunk.trim())
        .filter(Boolean);
    const parsed = [];

    for (const chunk of chunks) {
        const bracketed = chunk.match(/^\s*(?:[-*]\s*)?\[([^\]]+)\]\s*:\s*([\s\S]+)$/);
        const plain = bracketed ? null : chunk.match(/^\s*(?:[-*]\s*)?([^:\n]+?)\s*:\s*([\s\S]+)$/);
        const match = bracketed ?? plain;
        if (!match) continue;

        const senderName = validNames.get(normalizeCharacterName(match[1]));
        const content = match[2].trim();
        if (!senderName || !content) continue;

        const previousReply = parsed.find((reply) => reply.senderName === senderName);
        if (previousReply) {
            previousReply.content = `${previousReply.content}\n${content}`;
        } else {
            parsed.push({ senderName, content });
        }
    }

    if (parsed.length === 0) {
        throw new Error('The AI did not identify a valid line from a character configured in the group.');
    }

    return parsed;
};

const extractGroupResponseText = (result) => {
    const responseText = typeof result?.response?.text === 'function'
        ? result.response.text()
        : result?.response?.text;
    const response = responseText ||
        result?.text ||
        result?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (typeof response !== 'string' || !response.trim()) {
        throw new Error('The AI did not return a valid response for the group.');
    }

    return response.trim();
};

const populateCharacterFromSource = (groupCharacter, sourceCharacter) => {
    const sourceFields = {
        gender: sourceCharacter.genero,
        description: sourceCharacter.descricao,
        bio: sourceCharacter.bio,
        personality: sourceCharacter.personalidade,
        backstory: sourceCharacter.historia,
        rules: sourceCharacter.regras,
    };
    const character = {
        ...groupCharacter,
        name: clean(sourceCharacter.nome, 30),
        profile_image: groupCharacter.profile_image || clean(sourceCharacter.fotoia, 500),
    };

    for (const [field, value] of Object.entries(sourceFields)) {
        character[field] = character[field] || clean(value, CHARACTER_FIELD_LIMITS[field]);
    }

    return character;
};

// Validate a user message, generate character replies, and save both sides of the exchange.
export const sendGroupChatMessageService = async (id, userId, message, replyToId = null) => {
    const group = await getGroupChatByIdService(id, userId);
    const normalizedText = typeof message === 'string' ? message.trim() : '';

    if (!normalizedText) throw httpError(400, 'Message cannot be empty.');
    if (normalizedText.length > 4000) throw httpError(400, 'Message exceeds the 4000-character limit.');

    const normalizedReplyToId = replyToId === null || replyToId === undefined
        ? null
        : Number(replyToId);
    if (normalizedReplyToId !== null
        && (!Number.isInteger(normalizedReplyToId) || normalizedReplyToId < 1)) {
        throw httpError(400, 'Invalid quoted message.');
    }
    if (normalizedReplyToId !== null
        && !await groupChatRepository.getGroupChatMessageById(group.id, normalizedReplyToId)) {
        throw httpError(400, 'Quoted message not found.');
    }

    const characters = Array.isArray(group.personagens) ? group.personagens : [];
    if (characters.length === 0) throw httpError(400, 'This group has no configured characters yet.');

    const interCharacterExchange = shouldStartCharacterExchange(characters.length);
    const history = await groupChatRepository.getGroupChatMessages(group.id, 20);
    const contents = [
        {
            role: 'model',
            parts: [{ text: createGroupPrompt(group, interCharacterExchange) }],
        },
        ...history.map((entry) => ({
            role: entry.role === 'model' ? 'model' : 'user',
            parts: [{
                text: entry.role === 'model'
                    ? `[${entry.sender_name || characters[0].name}]: ${entry.content}`
                    : `[User]: ${entry.content}`,
            }],
        })),
        { role: 'user', parts: [{ text: `[User]: ${normalizedText}` }] },
    ];

    const response = extractGroupResponseText(await generateContent(contents));
    let replies;
    try {
        replies = parseGroupReplies(response, characters);
    } catch (error) {
        if (error.message !== 'The AI did not identify a valid line from a character configured in the group.') {
            throw error;
        }

        const correctedResponse = extractGroupResponseText(await generateContent([
            ...contents,
            { role: 'model', parts: [{ text: response }] },
            {
                role: 'user',
                parts: [{
                    text: `Reformate a resposta anterior. Use somente estes nomes exatos: ${characters.map((character) => character.name).join(', ')}. ` +
                        'Attribute each line to the correct character, do not invent new lines, and use [NOME EXATO]: dialogue. ' +
                        'Separate different lines with ||. Do not include text outside this format.',
                }],
            },
        ]));
        replies = parseGroupReplies(correctedResponse, characters);
    }

    const userMessage = await groupChatRepository.createGroupChatMessage(
        group.id,
        Number(userId),
        'user',
        normalizedText,
        null,
        normalizedReplyToId
    );
    const modelMessages = [];
    let previousModelMessageId = userMessage.id;

    for (const [index, reply] of replies.entries()) {
        const saved = await groupChatRepository.createGroupChatMessage(
            group.id,
            Number(userId),
            'model',
            reply.content,
            reply.senderName,
            getCharacterReplyToId(
                interCharacterExchange,
                index,
                previousModelMessageId,
                userMessage.id
            )
        );
        modelMessages.push(saved);
        previousModelMessageId = saved.id;
    }

    return { userMessage, replies: modelMessages, success: true };
};

// Validate and normalize group creation input before writing it to the repository.
export const createGroupChatService = async (data, userId) => {
    const create_user = userId ?? data.create_user;
    const name_group = clean(data.name_group, 60);
    const personagens = Array.isArray(data.personagens) ? data.personagens : [];

    if (!name_group) throw httpError(400, 'Group name is required.');
    if (!create_user) throw httpError(400, 'User not identified.');
    if (data.is_private !== undefined && typeof data.is_private !== 'boolean') {
        throw httpError(400, 'Group privacy must be private or public.');
    }
    if (personagens.length < 1 || personagens.length > MAX_CHARACTERS) {
        throw httpError(400, `The group must have between 1 and ${MAX_CHARACTERS} characters.`);
    }

    const cleanCharacters = personagens.map((p) => {
        const sourceCharacterPublicId = clean(p.source_character_public_id, 100);
        return {
            name: clean(p.name, 30),
            gender: clean(p.gender, CHARACTER_FIELD_LIMITS.gender),
            description: clean(p.description, CHARACTER_FIELD_LIMITS.description),
            bio: clean(p.bio, CHARACTER_FIELD_LIMITS.bio),
            personality: clean(p.personality, CHARACTER_FIELD_LIMITS.personality),
            backstory: clean(p.backstory, CHARACTER_FIELD_LIMITS.backstory),
            rules: clean(p.rules, CHARACTER_FIELD_LIMITS.rules),
            profile_image: clean(p.profile_image, 500),
            ...(sourceCharacterPublicId
                ? { source_character_public_id: sourceCharacterPublicId }
                : {}),
        };
    });

    if (cleanCharacters.some((p) => !p.name)) {
        throw httpError(400, 'Every character needs a name.');
    }

    for (const character of cleanCharacters) {
        if (!character.source_character_public_id) continue;

        const sourceCharacter = await findDataCharacterByPublicId(character.source_character_public_id);
        if (!sourceCharacter || Number(sourceCharacter.usuario_id) !== Number(create_user)) {
            throw httpError(400, 'Selected character not found in your account.');
        }

        Object.assign(character, populateCharacterFromSource(character, sourceCharacter));
    }

    const names = cleanCharacters.map((p) => p.name.toLowerCase());
    if (new Set(names).size !== names.length) {
        throw httpError(400, 'Characters cannot have repeated names.');
    }

    return groupChatRepository.createGroupChat({
        name_group,
        describe_group: clean(data.describe_group, 500),
        tags_group: toTagArray(data.tags_group),
        style_group: clean(data.style_group, 40),
        is_private: data.is_private ?? true,
        image_url: data.image_url ?? null,
        create_user,
        personagens: cleanCharacters,
    });
};

const getOwnedGroupForManagement = async (id, userId) => {
    const ownerId = Number(userId);
    if (!Number.isInteger(ownerId) || ownerId < 1) {
        throw httpError(401, 'User not identified.');
    }

    const group = await groupChatRepository.getGroupChatByIdentifier(normalizeGroupIdentifier(id));
    if (!group || Number(group.create_user) !== ownerId) {
        throw httpError(404, 'Group not found.');
    }

    return { group, groupId: group.id, ownerId };
};

export const clearGroupChatMessagesService = async (id, userId) => {
    const { groupId } = await getOwnedGroupForManagement(id, userId);
    const deletedCount = await groupChatRepository.clearGroupChatMessages(groupId);
    return { success: true, deletedCount };
};

const normalizeGroupUpdate = async (data, userId, existingGroup) => {
    const mergedData = {
        ...existingGroup,
        ...data,
        image_url: data.image_url === undefined ? existingGroup.image_url : data.image_url,
    };
    const name_group = clean(mergedData.name_group, 60);
    const personagens = Array.isArray(mergedData.personagens) ? mergedData.personagens : [];

    if (!name_group) throw httpError(400, 'Group name is required.');
    if (typeof mergedData.is_private !== 'boolean') {
        throw httpError(400, 'Group privacy must be private or public.');
    }
    if (personagens.length < 1 || personagens.length > MAX_CHARACTERS) {
        throw httpError(400, `The group must have between 1 and ${MAX_CHARACTERS} characters.`);
    }

    const cleanCharacters = personagens.map((character) => {
        const sourceCharacterPublicId = clean(character.source_character_public_id, 100);
        return {
            name: clean(character.name, 30),
            gender: clean(character.gender, CHARACTER_FIELD_LIMITS.gender),
            description: clean(character.description, CHARACTER_FIELD_LIMITS.description),
            bio: clean(character.bio, CHARACTER_FIELD_LIMITS.bio),
            personality: clean(character.personality, CHARACTER_FIELD_LIMITS.personality),
            backstory: clean(character.backstory, CHARACTER_FIELD_LIMITS.backstory),
            rules: clean(character.rules, CHARACTER_FIELD_LIMITS.rules),
            profile_image: clean(character.profile_image, 500),
            ...(sourceCharacterPublicId
                ? { source_character_public_id: sourceCharacterPublicId }
                : {}),
        };
    });

    if (cleanCharacters.some((character) => !character.name)) {
        throw httpError(400, 'Every character needs a name.');
    }

    const existingSourceIds = new Set(
        (Array.isArray(existingGroup.personagens) ? existingGroup.personagens : [])
            .map((character) => character.source_character_public_id)
            .filter(Boolean)
    );

    for (const character of cleanCharacters) {
        if (!character.source_character_public_id) continue;
        if (existingSourceIds.has(character.source_character_public_id)) continue;

        const sourceCharacter = await findDataCharacterByPublicId(character.source_character_public_id);
        if (!sourceCharacter || Number(sourceCharacter.usuario_id) !== Number(userId)) {
            throw httpError(400, 'Selected character not found in your account.');
        }

        Object.assign(character, populateCharacterFromSource(character, sourceCharacter));
    }

    const names = cleanCharacters.map((character) => character.name.toLowerCase());
    if (new Set(names).size !== names.length) {
        throw httpError(400, 'Characters cannot have repeated names.');
    }

    return {
        name_group,
        describe_group: clean(mergedData.describe_group, 500),
        tags_group: toTagArray(mergedData.tags_group),
        style_group: clean(mergedData.style_group, 40),
        is_private: mergedData.is_private,
        image_url: clean(mergedData.image_url, 500),
        create_user: userId,
        personagens: cleanCharacters,
    };
};

export const updateGroupChatService = async (id, data, userId) => {
    const { group, groupId, ownerId } = await getOwnedGroupForManagement(id, userId);
    const normalizedGroup = await normalizeGroupUpdate(data ?? {}, ownerId, group);
    const updatedGroup = await groupChatRepository.updateGroupChat(groupId, ownerId, normalizedGroup);
    if (!updatedGroup) throw httpError(404, 'Group not found.');
    return updatedGroup;
};

export const updateGroupChatVisibilityService = async (id, isPrivate, userId) => {
    if (typeof isPrivate !== 'boolean') {
        throw httpError(400, 'Group privacy must be private or public.');
    }
    const { groupId, ownerId } = await getOwnedGroupForManagement(id, userId);
    const updatedGroup = await groupChatRepository.updateGroupChatVisibility(groupId, ownerId, isPrivate);
    if (!updatedGroup) throw httpError(404, 'Group not found.');
    return updatedGroup;
};

export const deleteGroupChatService = async (id, userId) => {
    const { groupId, ownerId } = await getOwnedGroupForManagement(id, userId);
    const deleted = await groupChatRepository.deleteGroupChat(groupId, ownerId);
    if (!deleted) throw httpError(404, 'Group not found.');
};

export const _groupChatInternals = {
    MAX_CHARACTERS,
    createGroupPrompt,
    normalizeCharacterName,
    parseGroupReplies,
    populateCharacterFromSource,
    normalizeGroupIdentifier,
    shouldStartCharacterExchange,
    getCharacterReplyToId,
};