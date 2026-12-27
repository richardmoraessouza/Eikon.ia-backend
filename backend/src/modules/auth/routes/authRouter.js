import express from 'express';
import { verifyToken } from '../../../config/middleware/verifyToken.js';
import { optionalVerifyToken } from '../../../config/middleware/optionalVerifyToken.js';
import { authLimiter } from '../../../config/middleware/rateLimiter.js';
import {
  validateRegister,
  validateLogin,
  validateEmailParam
} from '../../../config/middleware/inputValidators.js';

import {
  addUser,
  loginUser,
  checkEmailAvailability,
  logoutUser,
  getCurrentUser
} from '../controllers/authController.js';

const router = express.Router();

// REGISTER - Create new user account
router.post('/register', authLimiter, validateRegister, addUser);

// LOGIN - Authenticate user with Google
router.post('/login', authLimiter, validateLogin, loginUser);

// LOGOUT & SESSION
router.post('/logout', optionalVerifyToken, logoutUser);
router.get('/me', verifyToken, getCurrentUser);

// SEARCH BY EMAIL - Get user public data
router.get('/check-email/:gmail', authLimiter, validateEmailParam, checkEmailAvailability);

export default router;