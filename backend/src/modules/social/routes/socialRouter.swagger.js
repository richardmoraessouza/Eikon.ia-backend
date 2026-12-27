/**
 * @swagger
 * tags:
 *   name: Social
 *   description: Likes, favorites, and relationships between users.
 */

/**
 * @swagger
 * /social/favorites/{usuario_id}/{personagem_id}:
 *   post:
 *     summary: Add or remove a character from favorites
 *     description: The user specified in the path must match the authenticated user.
 *     tags: [Social]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: usuario_id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *       - in: path
 *         name: personagem_id
 *         required: true
 *         description: Internal character ID or public_id.
 *         schema: { type: string, minLength: 1 }
 *     responses:
 *       '201':
 *         description: Character added to favorites.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: integer, example: 201 }
 *                 favorited: { type: boolean, example: true }
 *                 message: { type: string, example: Favorite added }
 *       '200':
 *         description: Character removed from favorites.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: integer, example: 200 }
 *                 favorited: { type: boolean, example: false }
 *                 message: { type: string, example: Favorite removed }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '403': { $ref: '#/components/responses/Forbidden' }
 *       '404': { $ref: '#/components/responses/NotFound' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /social/favorites-by-user/{usuario_id}:
 *   get:
 *     summary: List a user's favorite characters
 *     description: Visitors see only public characters; the owner can also see private characters. The hide_favorite_character preference hides the entire list from third parties.
 *     tags: [Social]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *       - {}
 *     parameters:
 *       - in: path
 *         name: usuario_id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       '200':
 *         description: Favorite list visible to the requester.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   public_id: { type: string, example: ch_123 }
 *                   nome: { type: string, example: Character }
 *                   fotoia: { type: string, nullable: true }
 *                   bio: { type: string, nullable: true }
 *                   usuario_id: { type: integer, nullable: true }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /social/toggle-like/{usuario_id}/{personagem_id}:
 *   post:
 *     summary: Add or remove a like from a character
 *     description: The user specified in the path must match the authenticated user.
 *     tags: [Social]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: usuario_id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *       - in: path
 *         name: personagem_id
 *         required: true
 *         description: Internal character ID or public_id.
 *         schema: { type: string, minLength: 1 }
 *     responses:
 *       '201':
 *         description: Like added.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 liked: { type: boolean, example: true }
 *                 message: { type: string, example: Like added }
 *       '200':
 *         description: Like removed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 liked: { type: boolean, example: false }
 *                 message: { type: string, example: Like removed }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '403': { $ref: '#/components/responses/Forbidden' }
 *       '404': { $ref: '#/components/responses/NotFound' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /social/likes-quantity/{personagem_id}:
 *   get:
 *     summary: Return the number of likes for a character
 *     tags: [Social]
 *     parameters:
 *       - in: path
 *         name: personagem_id
 *         required: true
 *         description: Internal character ID or public_id.
 *         schema: { type: string, minLength: 1 }
 *     responses:
 *       '200':
 *         description: Number of likes (zero if the character does not exist).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [personagem_id, likes]
 *               properties:
 *                 personagem_id: { type: string, example: ch_123 }
 *                 likes: { type: integer, minimum: 0, example: 42 }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /social/likes-by-user/{usuario_id}:
 *   get:
 *     summary: List characters liked by the authenticated user
 *     description: The user specified in the path must match the authenticated user.
 *     tags: [Social]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: usuario_id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       '200':
 *         description: List of public_id values for liked characters.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { type: string, example: ch_123 }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '403': { $ref: '#/components/responses/Forbidden' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /social/follow:
 *   post:
 *     summary: Follow another user
 *     tags: [Social]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [seguido_id]
 *             properties:
 *               seguido_id: { type: integer, minimum: 1, description: ID of the user to follow. }
 *           example: { seguido_id: 5 }
 *     responses:
 *       '201':
 *         description: Follow relationship created (or already existing).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: Following user }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /social/unfollow:
 *   delete:
 *     summary: Unfollow another user
 *     tags: [Social]
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [seguido_id]
 *             properties:
 *               seguido_id: { type: integer, minimum: 1, description: ID of the user to unfollow. }
 *           example: { seguido_id: 5 }
 *     responses:
 *       '200':
 *         description: Follow relationship removed (or already nonexistent).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: Unfollowed user }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '401': { $ref: '#/components/responses/Unauthorized' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /social/users/{id}/followers:
 *   get:
 *     summary: List a user's followers
 *     tags: [Social]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       '200':
 *         description: List of users following the specified user.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id: { type: integer }
 *                   nome: { type: string }
 *                   foto_perfil: { type: string, nullable: true }
 *                   frame: { type: string, nullable: true }
 *                   username: { type: string, nullable: true }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */

/**
 * @swagger
 * /social/users/{id}/following:
 *   get:
 *     summary: List who a user is following
 *     tags: [Social]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       '200':
 *         description: List of users followed by the specified user.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id: { type: integer }
 *                   nome: { type: string }
 *                   foto_perfil: { type: string, nullable: true }
 *                   frame: { type: string, nullable: true }
 *                   username: { type: string, nullable: true }
 *       '400': { $ref: '#/components/responses/BadRequest' }
 *       '500': { $ref: '#/components/responses/ServerError' }
 */