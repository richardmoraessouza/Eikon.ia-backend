import * as groupChatRepository from '../repositories/group_chatRepository.js';
import { findDataCharacterByPublicId } from '../../characters/repositories/characterRepository.js';
import { generateContent } from '../../chat/utils/geminiClient.js';

const MAX_CHARACTERS = 3;
const MAX_SESSION_SECONDS = 8 * 60 * 60;
const MIN_SESSION_SECONDS = 5;
const CHARACTER_FIELD_LIMITS = {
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
    const groupId = Number(id);
    if (!Number.isInteger(groupId) || groupId < 1) {
        throw httpError(400, 'Identificador do grupo inválido.');
    }

    const group = await groupChatRepository.getGroupChatById(groupId);
    if (!group || (group.is_private && Number(group.create_user) !== Number(userId))) {
        throw httpError(404, 'Grupo não encontrado.');
    }

    return group;
};

const normalizeProfileUserIds = (userId, viewerId) => {
    const normalizedUserId = Number(userId);
    const normalizedViewerId = Number(viewerId);
    if (!Number.isInteger(normalizedUserId) || normalizedUserId < 1) {
        throw httpError(400, 'Identificador do usuário inválido.');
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
        throw httpError(400, 'Identificador da mensagem inválido.');
    }

    const deleted = await groupChatRepository.deleteGroupChatMessage(
        group.id,
        normalizedMessageId,
        Number(userId)
    );
    if (!deleted) throw httpError(404, 'Mensagem não encontrada.');

    return { success: true, message: 'Mensagem excluída.' };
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
        throw httpError(400, 'Identificador da mensagem inválido.');
    }
    if (typeof isPinned !== 'boolean') {
        throw httpError(400, 'O estado de fixação deve ser verdadeiro ou falso.');
    }

    const updated = await groupChatRepository.toggleGroupChatMessagePin(
        group.id,
        normalizedMessageId,
        Number(userId),
        isPinned
    );
    if (!updated) throw httpError(404, 'Mensagem não encontrada.');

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

// Give Gemini a fixed roster and clear turn-taking rules for a coherent group scene.
const createGroupPrompt = (group) => {
    const characters = Array.isArray(group.personagens) ? group.personagens : [];
    const characterDescriptions = characters.map((character) => {
        const details = [
            character.description ? `Descrição: ${character.description}` : null,
            character.bio ? `Bio: ${character.bio}` : null,
            character.personality ? `Personalidade: ${character.personality}` : null,
            character.backstory ? `História / Backstory: ${character.backstory}` : null,
            character.rules ? `Regras específicas: ${character.rules}` : null,
        ].filter(Boolean).join('. ');
        return `- Nome exato: ${character.name}${details ? ` | ${details}` : ''}`;
    }).join('\n');

    return [
        `Você conduz a conversa do grupo "${group.name_group}" e interpreta somente os personagens configurados abaixo.`,
        group.describe_group ? `Descrição: ${group.describe_group}` : '',
        group.style_group ? `Estilo da conversa: ${group.style_group}` : '',
        Array.isArray(group.tags_group) && group.tags_group.length
            ? `Temas do grupo: ${group.tags_group.join(', ')}`
            : '',
        'Personagens do grupo:',
        characterDescriptions,
        'Regras para interpretar o elenco e conduzir a conversa:',
        '- Cada personagem mantém sua própria descrição, bio, personalidade, história, jeito de falar, opiniões e conhecimentos. Nunca misture duas personalidades.',
        '- Escolha quem responde com base no que a pessoa disse, nas características dos personagens e no histórico; não use sempre o primeiro personagem nem faça rodízio mecânico.',
        '- Se a pessoa chamar um personagem pelo nome ou fizer uma pergunta claramente dirigida a ele, esse personagem deve responder. Outros só entram se tiverem uma reação realmente útil.',
        '- Normalmente responda com um ou dois personagens; deixe o elenco participar ao longo da conversa, mas não obrigue todos a falar em toda mensagem.',
        '- Os personagens podem conversar entre si, reagir ao que outro disse, discordar, colaborar, fazer perguntas e dar continuidade a acontecimentos já iniciados, sem perder o foco na pessoa.',
        '- Preserve a continuidade: não reinicie a cena, não contradiga fatos estabelecidos e não afirme que um personagem fez algo que não apareceu na conversa.',
        '- Use a descrição, a bio, a personalidade, a história e as regras específicas como referência de cada personagem; o estilo do grupo define o ritmo e a forma geral da conversa.',
        '- Responda no idioma usado pela pessoa. Não crie personagens, nomes, narradores ou falas atribuídas a alguém fora da lista.',
        'Formato obrigatório da resposta (sem introdução nem conclusão fora das falas):',
        '[NOME EXATO DO PERSONAGEM]: fala ou ação natural do personagem',
        'Para mais de uma fala, separe cada bloco com ||, repetindo o formato e o nome exato. Não escreva várias falas sem identificação.',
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
        throw new Error('A IA não identificou uma fala válida de um personagem configurado no grupo.');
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
        throw new Error('A IA não retornou uma resposta válida para o grupo.');
    }

    return response.trim();
};

const populateCharacterFromSource = (groupCharacter, sourceCharacter) => {
    const sourceFields = {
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

    if (!normalizedText) throw httpError(400, 'A mensagem não pode ser vazia.');
    if (normalizedText.length > 4000) throw httpError(400, 'A mensagem ultrapassa o limite de 4000 caracteres.');

    const normalizedReplyToId = replyToId === null || replyToId === undefined
        ? null
        : Number(replyToId);
    if (normalizedReplyToId !== null
        && (!Number.isInteger(normalizedReplyToId) || normalizedReplyToId < 1)) {
        throw httpError(400, 'Mensagem citada inválida.');
    }
    if (normalizedReplyToId !== null
        && !await groupChatRepository.getGroupChatMessageById(group.id, normalizedReplyToId)) {
        throw httpError(400, 'Mensagem citada não encontrada.');
    }

    const characters = Array.isArray(group.personagens) ? group.personagens : [];
    if (characters.length === 0) throw httpError(400, 'Este grupo ainda não tem personagens configurados.');

    const history = await groupChatRepository.getGroupChatMessages(group.id, 20);
    const contents = [
        {
            role: 'model',
            parts: [{ text: createGroupPrompt(group) }],
        },
        ...history.map((entry) => ({
            role: entry.role === 'model' ? 'model' : 'user',
            parts: [{
                text: entry.role === 'model'
                    ? `[${entry.sender_name || characters[0].name}]: ${entry.content}`
                    : `[Pessoa usuária]: ${entry.content}`,
            }],
        })),
        { role: 'user', parts: [{ text: `[Pessoa usuária]: ${normalizedText}` }] },
    ];

    const response = extractGroupResponseText(await generateContent(contents));
    let replies;
    try {
        replies = parseGroupReplies(response, characters);
    } catch (error) {
        if (error.message !== 'A IA não identificou uma fala válida de um personagem configurado no grupo.') {
            throw error;
        }

        const correctedResponse = extractGroupResponseText(await generateContent([
            ...contents,
            { role: 'model', parts: [{ text: response }] },
            {
                role: 'user',
                parts: [{
                    text: `Reformate a resposta anterior. Use somente estes nomes exatos: ${characters.map((character) => character.name).join(', ')}. ` +
                        'Atribua cada fala ao personagem correto, não invente falas novas e use [NOME EXATO]: fala. ' +
                        'Separe falas diferentes com ||. Não inclua texto fora desse formato.',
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

    for (const reply of replies) {
        const saved = await groupChatRepository.createGroupChatMessage(
            group.id,
            Number(userId),
            'model',
            reply.content,
            reply.senderName,
            userMessage.id
        );
        modelMessages.push(saved);
    }

    return { userMessage, replies: modelMessages, success: true };
};

// Validate and normalize group creation input before writing it to the repository.
export const createGroupChatService = async (data, userId) => {
    const create_user = userId ?? data.create_user;
    const name_group = clean(data.name_group, 60);
    const personagens = Array.isArray(data.personagens) ? data.personagens : [];

    if (!name_group) throw httpError(400, 'O nome do grupo é obrigatório.');
    if (!create_user) throw httpError(400, 'Usuário não identificado.');
    if (data.is_private !== undefined && typeof data.is_private !== 'boolean') {
        throw httpError(400, 'A privacidade do grupo deve ser privada ou pública.');
    }
    if (personagens.length < 1 || personagens.length > MAX_CHARACTERS) {
        throw httpError(400, `O grupo precisa ter de 1 a ${MAX_CHARACTERS} personagens.`);
    }

    const cleanCharacters = personagens.map((p) => {
        const sourceCharacterPublicId = clean(p.source_character_public_id, 100);
        return {
            name: clean(p.name, 30),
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
        throw httpError(400, 'Todos os personagens precisam de nome.');
    }

    for (const character of cleanCharacters) {
        if (!character.source_character_public_id) continue;

        const sourceCharacter = await findDataCharacterByPublicId(character.source_character_public_id);
        if (!sourceCharacter || Number(sourceCharacter.usuario_id) !== Number(create_user)) {
            throw httpError(400, 'Personagem selecionado não encontrado na sua conta.');
        }

        Object.assign(character, populateCharacterFromSource(character, sourceCharacter));
    }

    const names = cleanCharacters.map((p) => p.name.toLowerCase());
    if (new Set(names).size !== names.length) {
        throw httpError(400, 'Os personagens não podem ter nomes repetidos.');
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
    const groupId = Number(id);
    const ownerId = Number(userId);
    if (!Number.isInteger(groupId) || groupId < 1) {
        throw httpError(400, 'Identificador do grupo inválido.');
    }
    if (!Number.isInteger(ownerId) || ownerId < 1) {
        throw httpError(401, 'Usuário não identificado.');
    }

    const group = await groupChatRepository.getGroupChatById(groupId);
    if (!group || Number(group.create_user) !== ownerId) {
        throw httpError(404, 'Grupo não encontrado.');
    }

    return { group, groupId, ownerId };
};

const normalizeGroupUpdate = async (data, userId, existingGroup) => {
    const mergedData = {
        ...existingGroup,
        ...data,
        image_url: data.image_url === undefined ? existingGroup.image_url : data.image_url,
    };
    const name_group = clean(mergedData.name_group, 60);
    const personagens = Array.isArray(mergedData.personagens) ? mergedData.personagens : [];

    if (!name_group) throw httpError(400, 'O nome do grupo é obrigatório.');
    if (typeof mergedData.is_private !== 'boolean') {
        throw httpError(400, 'A privacidade do grupo deve ser privada ou pública.');
    }
    if (personagens.length < 1 || personagens.length > MAX_CHARACTERS) {
        throw httpError(400, `O grupo precisa ter de 1 a ${MAX_CHARACTERS} personagens.`);
    }

    const cleanCharacters = personagens.map((character) => {
        const sourceCharacterPublicId = clean(character.source_character_public_id, 100);
        return {
            name: clean(character.name, 30),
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
        throw httpError(400, 'Todos os personagens precisam de nome.');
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
            throw httpError(400, 'Personagem selecionado não encontrado na sua conta.');
        }

        Object.assign(character, populateCharacterFromSource(character, sourceCharacter));
    }

    const names = cleanCharacters.map((character) => character.name.toLowerCase());
    if (new Set(names).size !== names.length) {
        throw httpError(400, 'Os personagens não podem ter nomes repetidos.');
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
    if (!updatedGroup) throw httpError(404, 'Grupo não encontrado.');
    return updatedGroup;
};

export const updateGroupChatVisibilityService = async (id, isPrivate, userId) => {
    if (typeof isPrivate !== 'boolean') {
        throw httpError(400, 'A privacidade do grupo deve ser privada ou pública.');
    }
    const { groupId, ownerId } = await getOwnedGroupForManagement(id, userId);
    const updatedGroup = await groupChatRepository.updateGroupChatVisibility(groupId, ownerId, isPrivate);
    if (!updatedGroup) throw httpError(404, 'Grupo não encontrado.');
    return updatedGroup;
};

export const deleteGroupChatService = async (id, userId) => {
    const { groupId, ownerId } = await getOwnedGroupForManagement(id, userId);
    const deleted = await groupChatRepository.deleteGroupChat(groupId, ownerId);
    if (!deleted) throw httpError(404, 'Grupo não encontrado.');
};

export const _groupChatInternals = {
    MAX_CHARACTERS,
    createGroupPrompt,
    normalizeCharacterName,
    parseGroupReplies,
    populateCharacterFromSource,
};