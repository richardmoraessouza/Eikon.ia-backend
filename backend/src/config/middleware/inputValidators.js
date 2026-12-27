import { body, param, query, validationResult } from 'express-validator';
import sanitizeHtml from 'sanitize-html';

/**
 * ✅ NOVO: Sanitizar HTML/scripts em campos de texto
 * Previne XSS (Cross-Site Scripting)
 */
const sanitizeText = (text) => {
  if (!text) return text;
  return sanitizeHtml(text, {
    allowedTags: [],  // Não permite HTML tags
    allowedAttributes: {},
    disallowedTagsMode: 'discard'
  }).trim();
};

/**
 * Middleware para tratar erros de validação
 * Retorna 400 Bad Request com detalhes dos erros
 */
export const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array().map(e => ({
        field: e.param,
        message: e.msg,
        value: e.value
      }))
    });
  }
  next();
};

// ==========================================
// VALIDAÇÃO: AUTH (Login/Register)
// ==========================================

export const validateRegister = [
  body('credential')
    .trim()
    .notEmpty()
    .withMessage('Google credential is required'),
  
  body('nome')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 1, max: 100 })
    .withMessage('Name must be between 1 and 100 characters')
    .customSanitizer(value => sanitizeText(value))  // ✅ Remove HTML/scripts
    .matches(/^[\p{L} -]+$/u)
    .withMessage('Name contains invalid characters'),
  
  body('username')
    .trim()
    .notEmpty()
    .withMessage('Username is required')
    .isLength({ min: 3, max: 20 })
    .withMessage('Username must be between 3 and 20 characters')
    .customSanitizer(value => sanitizeText(value))
    .matches(/^[a-zA-Z0-9._]+$/)
    .withMessage('Username contains invalid characters'),

  body('imgPerfil')
    .optional()
    .trim()
    .custom((value) => {
      if (!value) return true; // Campo opcional
      // ✅ Apenas HTTPS (mais seguro)
      const isHttpsUrl = /^https:\/\/.+/.test(value);
      const isDataUrl = /^data:image\/\w+;base64,.+/.test(value);
      if (!isHttpsUrl && !isDataUrl) {
        throw new Error('Invalid image URL (use HTTPS or Base64)');
      }
      return true;
    }),
  
  handleValidationErrors
];

export const validateLogin = [
  body('credential')
    .trim()
    .notEmpty()
    .withMessage('Google credential is required'),
  
  handleValidationErrors
];

export const validateEmailParam = [
  param('gmail')
    .isEmail()
    .withMessage('Invalid email address'),

  handleValidationErrors
];

export const validateDiscoveryRequest = [
  param('usuarioId')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .bail(),

  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('page must be an integer greater than zero'),

  query('limit')
    .optional()
    .isInt({ min: 1 })
    .withMessage('limit must be an integer greater than zero'),

  handleValidationErrors
];

export const validateDailyMissionsRequest = [
  param('usuarioId')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .toInt(),

  handleValidationErrors
];

export const validateMissionProgress = [
  body('usuarioId')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .toInt(),

  body('missionId')
    .isInt({ min: 1 })
    .withMessage('Invalid mission ID')
    .toInt(),

  body('incremento')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Increment must be a positive integer')
    .toInt(),

  handleValidationErrors
];

export const validateMissionClaim = [
  param('missionId')
    .isInt({ min: 1 })
    .withMessage('Invalid mission ID')
    .toInt(),

  handleValidationErrors
];

export const validateRatingsCategoryRequest = [
  param('slug')
    .trim()
    .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i)
    .withMessage('Category slug is invalid'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage('limit must be an integer between 1 and 50')
    .toInt(),

  query('offset')
    .optional()
    .isInt({ min: 0 })
    .withMessage('offset must be a non-negative integer')
    .toInt(),

  handleValidationErrors
];

export const validateRatingsCharacterId = [
  param('characterId')
    .isInt({ min: 1 })
    .withMessage('Character ID must be a positive integer')
    .toInt(),

  handleValidationErrors
];

// ==========================================
// VALIDAÇÃO: CHARACTER (Personagem)
// ==========================================

export const validateCharacterId = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid character ID')
    .toInt(),
  
  handleValidationErrors
];

export const validateUsuarioId = [
  param('usuarioId')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .toInt(),
  
  handleValidationErrors
];

export const validateUserIdParam = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .toInt(),

  handleValidationErrors
];

const characterPublicIdValidation = param('publicId')
  .trim()
  .notEmpty()
  .withMessage('Character public ID is required');

export const validatePublicId = [
  characterPublicIdValidation,

  handleValidationErrors
];

export const validateCharacterVisibility = [
  characterPublicIdValidation,
  body('is_public')
    .exists()
    .withMessage('The is_public field is required')
    .bail()
    .isBoolean()
    .withMessage('The is_public field must be a boolean')
    .toBoolean(),

  handleValidationErrors
];

export const validateCharacterSearch = [
  query()
    .custom((value, { req }) => {
      const nomePersonagem = req.query.nomePersonagem || req.query.q;
      const searchTerm = typeof nomePersonagem === 'string' ? nomePersonagem.trim() : '';

      if (!searchTerm) {
        throw new Error('Character name is required');
      }
      if (searchTerm.length < 1 || searchTerm.length > 100) {
        throw new Error('Name must be between 1 and 100 characters');
      }
      return true;
    }),
  
  handleValidationErrors
];

export const validateCreateCharacter = [
  param('usuarioId')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .toInt(),

  body('is_public')
    .optional()
    .isBoolean()
    .withMessage('Visibility must be a boolean')
    .toBoolean(),
  
  body('nome')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 1, max: 100 })
    .withMessage('Name must be between 1 and 100 characters')
    .customSanitizer(value => sanitizeText(value)),  // ✅ Remove HTML/scripts
  
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio must be at most 500 characters')
    .customSanitizer(value => sanitizeText(value)),  // ✅ Remove HTML/scripts
  
  body('tipo_personagem')
    .trim()
    .notEmpty()
    .withMessage('Character type is required')
    .isIn(['ficcional', 'person'])
    .withMessage('Type must be "ficcional" or "person"'),
  
  body('personalidade')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Personality must be at most 1000 characters')
    .customSanitizer(value => sanitizeText(value)),  // ✅ Remove HTML/scripts
  
  body('comportamento')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Behavior must be at most 1000 characters')
    .customSanitizer(value => sanitizeText(value)),  // ✅ Remove HTML/scripts
  
  body('fotoia')
    .optional()
    .trim()
    .custom((value) => {
      if (!value) return true; // Campo opcional
      const isHttpUrl = /^https?:\/\/.+/.test(value);
      const isRelativePath = /^\/?[A-Za-z0-9._~!$&'()*+,;=:@/-]+(?:\.[A-Za-z0-9._~!$&'()*+,;=:@-]+)?$/.test(value);
      const isDataUrl = /^data:image\/\w+;base64,.+/.test(value);
      if (!isHttpUrl && !isRelativePath && !isDataUrl) {
        throw new Error('Invalid photo URL (use HTTP/HTTPS, a relative path, or Base64)');
      }
      return true;
    }),
  
  handleValidationErrors
];

export const validateUpdateCharacter = [
  param('id')
    .trim()
    .notEmpty()
    .withMessage('Invalid character ID')
    .custom((value) => {
      if (!value) {
        throw new Error('Invalid character ID');
      }
      const trimmed = String(value).trim();
      if (/^\d+$/.test(trimmed)) return true;
      if (/^[A-Za-z0-9_-]+$/.test(trimmed)) return true;
      throw new Error('Invalid character ID');
    }),

  body('is_public')
    .optional()
    .isBoolean()
    .withMessage('Visibility must be a boolean')
    .toBoolean(),
  
  body('nome')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Name must be between 1 and 100 characters'),
  
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio must be at most 500 characters'),
  
  body('tipo_personagem')
    .optional()
    .trim()
    .isIn(['ficcional', 'person'])
    .withMessage('Type must be "ficcional" or "person"'),
  
  body('personalidade')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Personality must be at most 1000 characters'),
  
  body('fotoia')
    .optional()
    .trim()
    .custom((value) => {
      if (!value) return true; // Campo opcional
      const isHttpUrl = /^https?:\/\/.+/.test(value);
      const isRelativePath = /^\/?[A-Za-z0-9._~!$&'()*+,;=:@/-]+(?:\.[A-Za-z0-9._~!$&'()*+,;=:@-]+)?$/.test(value);
      const isDataUrl = /^data:image\/\w+;base64,.+/.test(value);
      if (!isHttpUrl && !isRelativePath && !isDataUrl) {
        throw new Error('Invalid photo URL (use HTTP/HTTPS, a relative path, or Base64)');
      }
      return true;
    }),
  
  handleValidationErrors
];

// ==========================================
// VALIDAÇÃO: CHAT
// ==========================================

export const validateChatMessage = [
  param('personagemId')
    .trim()
    .notEmpty()
    .withMessage('Invalid character ID'),
  
  body('message')
    .trim()
    .notEmpty()
    .withMessage('Message cannot be empty')
    .isLength({ min: 1, max: 4000 })
    .withMessage('Message must be between 1 and 4000 characters')
    .customSanitizer(value => sanitizeText(value)),  // ✅ Remove HTML/scripts

  body('replyToId')
    .optional({ nullable: true })
    .isInt({ min: 1 })
    .withMessage('Invalid replyToId')
    .toInt(),

  body('isVoiceCall')
    .optional()
    .isBoolean()
    .withMessage('Invalid isVoiceCall')
    .toBoolean(),
  
  handleValidationErrors
];

// ==========================================
// VALIDAÇÃO: SOCIAL (Likes, Favoritos)
// ==========================================

// Validar apenas personagem_id
export const validatePersonagemId = [
  param('personagem_id')
    .trim()
    .notEmpty()
    .withMessage('Invalid character ID'),
  
  handleValidationErrors
];

// Validar apenas usuario_id (in URL params)
export const validateUsuarioIdParam = [
  param('usuario_id')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .toInt(),
  
  handleValidationErrors
];

// Validar usuario_id e personagem_id (para rotas com ambos)
export const validateSocialAction = [
  param('usuario_id')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .toInt(),
  
  param('personagem_id')
    .trim()
    .notEmpty()
    .withMessage('Invalid character ID'),
  
  handleValidationErrors
];

export const validateFollowTarget = [
  body('seguido_id')
    .isInt({ min: 1 })
    .withMessage('The user ID to follow must be a positive integer')
    .toInt(),

  handleValidationErrors
];

// Validar ID genérico (para followers/following)
export const validateIdParam = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Invalid ID')
    .toInt(),
  
  handleValidationErrors
];

export const validateRecentCharacter = [
  param('usuarioId')
    .isInt({ min: 1 })
    .withMessage('Invalid user ID')
    .toInt(),
  
  param('personagemId')
    .trim()
    .notEmpty()
    .withMessage('Invalid character ID'),
  
  handleValidationErrors
];
