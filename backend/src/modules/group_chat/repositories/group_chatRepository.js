import db from '../../../config/db.js';
import { nanoid } from 'nanoid';

export const getGroupChats = async (viewerId, limit, offset) => {
    const result = await db.query(
        `SELECT id, public_id, name_group, describe_group, tags_group, style_group,
                is_private, image_url, create_time_group, create_user, personagens
         FROM personia2.grupo_chat
         WHERE is_private = FALSE
            OR COALESCE(create_user = $1, FALSE)
         ORDER BY create_time_group DESC NULLS LAST, id DESC
         LIMIT $2 OFFSET $3`,
        [viewerId, limit, offset]
    );

    return result.rows;
}

// Read the group record used by both the group header and authorization checks.
export const getGroupChatById = async (id) => {
    const result = await db.query(
        `SELECT id, public_id, name_group, describe_group, tags_group, style_group,
                is_private, image_url, create_time_group, create_user, personagens
         FROM personia2.grupo_chat
         WHERE id = $1`,
        [id]
    );

    return result.rows[0] ?? null;
};

export const getGroupChatByIdentifier = async (identifier) => {
    const result = await db.query(
        `SELECT id, public_id, name_group, describe_group, tags_group, style_group,
                is_private, image_url, create_time_group, create_user, personagens
         FROM personia2.grupo_chat
         WHERE public_id = $1
            OR id = CASE
                WHEN $1 ~ '^\\d+$' THEN $1::integer
                ELSE NULL
            END
         LIMIT 1`,
        [identifier]
    );

    return result.rows[0] ?? null;
};

// List groups created by a profile, hiding private groups from other viewers.
export const getCreatedGroupChatsByUser = async (userId, viewerId) => {
    const result = await db.query(
        `SELECT id, public_id, name_group, describe_group, is_private, image_url,
                create_time_group, create_user, personagens
         FROM personia2.grupo_chat
         WHERE create_user = $1
           AND (COALESCE($1 = $2, FALSE) OR is_private = FALSE)
         ORDER BY create_time_group DESC NULLS LAST, id DESC
         LIMIT 50`,
        [userId, viewerId]
    );

    return result.rows;
};

// List distinct groups where the user has sent a message, newest conversation first.
export const getRecentGroupChatsByUser = async (userId, viewerId) => {
    const result = await db.query(
        `SELECT g.id, g.public_id, g.name_group, g.describe_group, g.is_private, g.image_url,
                g.create_time_group, g.create_user, g.personagens,
                MAX(m.criado_em) AS last_conversation_at
         FROM personia2.grupo_chat_mensagens m
         JOIN personia2.grupo_chat g ON g.id = m.grupo_id
         WHERE m.usuario_id = $1
           AND m.role = 'user'
           AND (
             COALESCE($1 = $2, FALSE)
             OR (
               g.is_private = FALSE
               AND NOT COALESCE(
                 (SELECT hide_recent_character
                  FROM personia2.usuarios
                  WHERE id = $1),
                 FALSE
               )
             )
           )
         GROUP BY g.id
         ORDER BY MAX(m.criado_em) DESC, g.id DESC
         LIMIT 50`,
        [userId, viewerId]
    );

    return result.rows;
};

// Return the latest messages in chronological order for the group conversation.
export const getGroupChatMessages = async (groupId, limit = 100) => {
    const result = await db.query(
        `SELECT message.id, message.role, message.sender_name, message.content,
                message.reply_to_id, message.is_pinned, message.criado_em,
                quoted.role AS quoted_role,
                quoted.sender_name AS quoted_sender_name,
                quoted.content AS quoted_content
         FROM personia2.grupo_chat_mensagens message
         LEFT JOIN personia2.grupo_chat_mensagens quoted
           ON quoted.id = message.reply_to_id
          AND quoted.grupo_id = message.grupo_id
         WHERE message.grupo_id = $1
         ORDER BY message.criado_em DESC, message.id DESC
         LIMIT $2`,
        [groupId, limit]
    );

    return result.rows.reverse();
};

// Persist either a user message or a named character response for one group.
export const getGroupChatMessageById = async (groupId, messageId) => {
    const result = await db.query(
        `SELECT id, role, sender_name, content, reply_to_id, criado_em
         FROM personia2.grupo_chat_mensagens
         WHERE grupo_id = $1 AND id = $2`,
        [groupId, messageId]
    );

    return result.rows[0] ?? null;
};

export const createGroupChatMessage = async (
    groupId,
    userId,
    role,
    content,
    senderName = null,
    replyToId = null
) => {
    const result = await db.query(
        `INSERT INTO personia2.grupo_chat_mensagens
            (grupo_id, usuario_id, role, sender_name, content, reply_to_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, role, sender_name, content, reply_to_id, criado_em`,
        [groupId, userId, role, senderName, content, replyToId]
    );

    return result.rows[0];
};

export const deleteGroupChatMessage = async (groupId, messageId, userId) => {
    const result = await db.query(
        `DELETE FROM personia2.grupo_chat_mensagens
         WHERE grupo_id = $1 AND id = $2 AND usuario_id = $3
         RETURNING id`,
        [groupId, messageId, userId]
    );

    return result.rows[0] ?? null;
};

export const clearGroupChatMessages = async (groupId) => {
    const result = await db.query(
        `DELETE FROM personia2.grupo_chat_mensagens
         WHERE grupo_id = $1`,
        [groupId]
    );

    return result.rowCount;
};

export const toggleGroupChatMessagePin = async (
    groupId,
    messageId,
    userId,
    isPinned
) => {
    const result = await db.query(
        `UPDATE personia2.grupo_chat_mensagens
         SET is_pinned = $4
         WHERE grupo_id = $1 AND id = $2 AND usuario_id = $3
         RETURNING id, role, sender_name, content, reply_to_id, is_pinned, criado_em`,
        [groupId, messageId, userId, isPinned]
    );

    return result.rows[0] ?? null;
};

export const addGroupConversationTime = async (userId, groupId, seconds) => {
    const result = await db.query(
        `INSERT INTO personia2.group_conversation_time
            (usuario_id, grupo_id, total_seconds, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (usuario_id, grupo_id)
         DO UPDATE SET
            total_seconds = personia2.group_conversation_time.total_seconds + EXCLUDED.total_seconds,
            updated_at = NOW()
         RETURNING total_seconds, updated_at`,
        [userId, groupId, seconds]
    );

    return result.rows[0];
};

export const getGroupConversationTime = async (userId, groupId) => {
    const result = await db.query(
        `SELECT total_seconds, updated_at
         FROM personia2.group_conversation_time
         WHERE usuario_id = $1 AND grupo_id = $2`,
        [userId, groupId]
    );

    return result.rows[0] ?? { total_seconds: 0 };
};

// Insert group metadata and its configured character list as JSONB.
export const createGroupChat = async (group) => {
    const {
        name_group,
        describe_group,
        tags_group,
        style_group,
        is_private,
        image_url,
        create_user,
        personagens,
    } = group;

    const result = await db.query(
        `INSERT INTO personia2.grupo_chat
            (public_id, name_group, describe_group, tags_group, style_group, is_private, image_url, create_user, personagens)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
         RETURNING id, public_id, name_group`,
        [
            nanoid(),
            name_group,
            describe_group,
            tags_group,
            style_group,
            is_private,
            image_url,
            create_user,
            JSON.stringify(personagens),
        ]
    );

    return result.rows[0];
};

export const updateGroupChat = async (id, userId, group) => {
    const result = await db.query(
        `UPDATE personia2.grupo_chat
         SET name_group = $3, describe_group = $4, tags_group = $5,
             style_group = $6, is_private = $7, image_url = $8, personagens = $9::jsonb
         WHERE id = $1 AND create_user = $2
         RETURNING id, public_id, name_group, describe_group, tags_group, style_group,
                   is_private, image_url, create_time_group, create_user, personagens`,
        [
            id,
            userId,
            group.name_group,
            group.describe_group,
            group.tags_group,
            group.style_group,
            group.is_private,
            group.image_url,
            JSON.stringify(group.personagens),
        ]
    );

    return result.rows[0] ?? null;
};

export const updateGroupChatVisibility = async (id, userId, isPrivate) => {
    const result = await db.query(
        `UPDATE personia2.grupo_chat
         SET is_private = $3
         WHERE id = $1 AND create_user = $2
         RETURNING id, public_id, name_group, is_private, create_user`,
        [id, userId, isPrivate]
    );

    return result.rows[0] ?? null;
};

export const deleteGroupChat = async (id, userId) => {
    const result = await db.query(
        `DELETE FROM personia2.grupo_chat
         WHERE id = $1 AND create_user = $2
         RETURNING id`,
        [id, userId]
    );

    return result.rows.length > 0;
};