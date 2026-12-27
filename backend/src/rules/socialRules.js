/**
 * REGRAS DE NEGÓCIO - AÇÕES SOCIAIS
 * Todas as regras relacionadas a likes, favoritos, seguidores
 */

export const SOCIAL_RULES = {
  // Validações gerais
  MIN_USER_ID: 1,
  MIN_CHARACTER_ID: 1,
  
  // Erros
  INVALID_USER_ERROR: 'Invalid user',
  INVALID_CHARACTER_ERROR: 'Invalid character',
  USER_NOT_FOUND_ERROR: 'User not found',
  CHARACTER_NOT_FOUND_ERROR: 'Character not found',
  ALREADY_LIKED_ERROR: 'You already liked this character',
  ALREADY_FAVORITADO_ERROR: 'You already favorited this character',
  ALREADY_SEGUINDO_ERROR: 'You already follow this character',
  CANNOT_LIKE_OWN_CHARACTER: 'You cannot like your own character',
  CANNOT_FAVORITE_OWN_CHARACTER: 'You cannot favorite your own character',
  CANNOT_FOLLOW_OWN_CHARACTER: 'You cannot follow your own character',
};

/**
 * Valida IDs para operações sociais
 */
export const validateSocialIds = (userId, characterId) => {
  if (!userId || userId < SOCIAL_RULES.MIN_USER_ID) {
    return { valid: false, error: SOCIAL_RULES.INVALID_USER_ERROR };
  }

  if (!characterId || characterId < SOCIAL_RULES.MIN_CHARACTER_ID) {
    return { valid: false, error: SOCIAL_RULES.INVALID_CHARACTER_ERROR };
  }

  return { valid: true };
};

/**
 * Valida se usuário está tentando fazer ação em seu próprio personagem
 */
export const validateNotOwnCharacter = (userId, characterOwnerId, action = 'action') => {
  if (userId === characterOwnerId) {
    return { valid: false, error: `You cannot perform ${action} on your own character` };
  }

  return { valid: true };
};
