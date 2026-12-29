/**
 * @swagger
 * tags:
 *   name: Group Chat
 *   description: Group setup, profile listings, group metadata, and AI-powered group conversations.
 */

/**
 * @swagger
 * /group-chat/create_group_chat:
 *   post:
 *     summary: Create a group conversation
 *     description: Creates a group with one to three configured characters. Selected characters must belong to the authenticated user; their saved details fill fields not supplied in the request.
 *     tags: [Group Chat]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name_group, is_private, personagens]
 *             properties:
 *               name_group: { type: string, maxLength: 60, example: "Aventura" }
 *               describe_group: { type: string, nullable: true, maxLength: 500 }
 *               tags_group:
 *                 type: array
 *                 maxItems: 10
 *                 items: { type: string }
 *               style_group: { type: string, nullable: true, maxLength: 40, example: "narrativo" }
 *               is_private: { type: boolean }
 *               image_url: { type: string, nullable: true, format: uri }
 *               personagens:
 *                 type: array
 *                 minItems: 1
 *                 maxItems: 3
 *                 items:
 *                   type: object
 *                   required: [name]
 *                   properties:
 *                     name: { type: string, maxLength: 30 }
 *                     gender: { type: string, nullable: true, maxLength: 50 }
 *                     description: { type: string, nullable: true, maxLength: 300 }
 *                     bio: { type: string, nullable: true, maxLength: 500 }
 *                     personality: { type: string, nullable: true, maxLength: 500 }
 *                     backstory: { type: string, nullable: true, maxLength: 1000 }
 *                     rules: { type: string, nullable: true, maxLength: 500 }
 *                     source_character_public_id: { type: string, description: Public ID of a character owned by the authenticated user. Its saved details fill fields not supplied in the request. }
 *     responses:
 *       '201':
 *         description: Group created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id: { type: integer, example: 18 }
 *                 public_id: { type: string, example: "V1StGXR8_Z5jdHi6B-myT" }
 *                 name_group: { type: string, example: "Aventura" }
 *       '400': { description: Invalid group data or referenced user/character. }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '409': { description: A character name conflicts with an existing group entry. }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /group-chat/groups:
 *   get:
 *     summary: List visible groups
 *     description: Authentication is optional. Returns public groups and private groups owned by the authenticated viewer, newest first.
 *     tags: [Group Chat]
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 10, default: 10 }
 *       - in: query
 *         name: offset
 *         schema: { type: integer, minimum: 0, default: 0 }
 *     responses:
 *       '200':
 *         description: One page of visible groups.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id: { type: integer }
 *                   public_id: { type: string }
 *                   name_group: { type: string }
 *                   describe_group: { type: string, nullable: true }
 *                   is_private: { type: boolean }
 *                   image_url: { type: string, nullable: true }
 *                   create_user: { type: integer }
 *                   personagens: { type: array, items: { type: object } }
 *       '400': { description: Invalid pagination parameters. }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /group-chat/user/{userId}/created:
 *   get:
 *     summary: List groups created by a profile
 *     description: Authentication is optional. Private groups are returned only when the viewer is the profile owner.
 *     tags: [Group Chat]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       '200':
 *         description: Groups created by the user, newest first.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id: { type: integer }
 *                   public_id: { type: string }
 *                   name_group: { type: string }
 *                   describe_group: { type: string, nullable: true }
 *                   is_private: { type: boolean }
 *                   image_url: { type: string, nullable: true }
 *                   create_time_group: { type: string, format: date-time, nullable: true }
 *                   create_user: { type: integer }
 *                   personagens: { type: array, items: { type: object } }
 *       '400': { description: Invalid user ID. }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /group-chat/user/{userId}/recent:
 *   get:
 *     summary: List a profile's recent group conversations
 *     description: Authentication is optional. Other viewers see only public groups, and the profile's recent-activity privacy setting is enforced.
 *     tags: [Group Chat]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       '200':
 *         description: Distinct group conversations ordered by the user's latest message.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id: { type: integer }
 *                   public_id: { type: string }
 *                   name_group: { type: string }
 *                   describe_group: { type: string, nullable: true }
 *                   is_private: { type: boolean }
 *                   image_url: { type: string, nullable: true }
 *                   create_time_group: { type: string, format: date-time, nullable: true }
 *                   create_user: { type: integer }
 *                   personagens: { type: array, items: { type: object } }
 *                   last_conversation_at: { type: string, format: date-time }
 *       '400': { description: Invalid user ID. }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /group-chat/{id}:
 *   get:
 *     summary: Get group metadata
 *     description: Requires authentication. Private groups can only be viewed by their creator.
 *     tags: [Group Chat]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, example: "V1StGXR8_Z5jdHi6B-myT" }
 *     responses:
 *       '200':
 *         description: Group details, including its configured characters.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 id: { type: integer }
 *                 public_id: { type: string }
 *                 name_group: { type: string }
 *                 describe_group: { type: string, nullable: true }
 *                 tags_group: { type: array, items: { type: string } }
 *                 style_group: { type: string, nullable: true }
 *                 is_private: { type: boolean }
 *                 image_url: { type: string, nullable: true }
 *                 create_time_group: { type: string, format: date-time }
 *                 create_user: { type: integer }
 *                 personagens:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       name: { type: string }
 *                       gender: { type: string, nullable: true }
 *                       description: { type: string, nullable: true }
 *                       bio: { type: string, nullable: true }
 *                       personality: { type: string, nullable: true }
 *                       backstory: { type: string, nullable: true }
 *                       rules: { type: string, nullable: true }
 *       '400': { description: Invalid group ID. }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '404': { $ref: '#/components/responses/NotFound' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /group-chat/{id}/messages:
 *   get:
 *     summary: Get group conversation history
 *     description: Returns the most recent 100 messages in chronological order. Requires authentication and access to the group.
 *     tags: [Group Chat]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       '200':
 *         description: Group message history.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id: { type: integer }
 *                   role: { type: string, enum: [user, model] }
 *                   sender_name: { type: string, nullable: true }
 *                   content: { type: string }
 *                   criado_em: { type: string, format: date-time }
 *       '400': { description: Invalid group ID. }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '404': { $ref: '#/components/responses/NotFound' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 *   delete:
 *     summary: Clear the group conversation
 *     description: Deletes all messages in the shared group conversation. Only the group creator can perform this action.
 *     tags: [Group Chat]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       '200':
 *         description: Conversation cleared.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 deletedCount: { type: integer }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '404': { $ref: '#/components/responses/NotFound' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 *   post:
 *     summary: Send a message to the group
 *     description: Saves the user's message, generates responses from configured group characters, and saves each attributed reply.
 *     tags: [Group Chat]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [message]
 *             properties:
 *               message: { type: string, minLength: 1, maxLength: 4000, example: "What do you think about exploring the forest?" }
 *     responses:
 *       '200':
 *         description: The user's message and one or more group-character replies.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 userMessage:
 *                   type: object
 *                   properties:
 *                     id: { type: integer }
 *                     role: { type: string, enum: [user] }
 *                     sender_name: { type: string, nullable: true }
 *                     content: { type: string }
 *                     criado_em: { type: string, format: date-time }
 *                 replies:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id: { type: integer }
 *                       role: { type: string, enum: [model] }
 *                       sender_name: { type: string }
 *                       content: { type: string }
 *                       criado_em: { type: string, format: date-time }
 *                 success: { type: boolean, example: true }
 *       '400': { description: Empty/long message or group with no configured characters. }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '404': { $ref: '#/components/responses/NotFound' }
 *       '429': { description: Too many chat requests. }
 *       '503': { description: The AI service is currently unavailable. }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */
