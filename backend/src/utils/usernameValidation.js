const USERNAME_REGEX = /^[A-Za-z0-9._]+$/;

const createUsernameError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const validateUsername = (username, { required = true } = {}) => {
  if (username === undefined || username === null) {
    if (required) {
      throw createUsernameError('Username is required.');
    }
    return undefined;
  }

  const normalized = String(username);

  if (!normalized) {
    throw createUsernameError('Username is required.');
  }

  if (/\s/.test(normalized)) {
    throw createUsernameError('Username cannot contain spaces.');
  }

  if (normalized.length < 3 || normalized.length > 20) {
    throw createUsernameError('Username must be between 3 and 20 characters.');
  }

  if (!USERNAME_REGEX.test(normalized)) {
    throw createUsernameError('Username can contain only letters, numbers, periods (.), and underscores (_).');
  }

  const lettersCount = (normalized.match(/[A-Za-z]/g) || []).length;
  if (lettersCount < 3) {
    throw createUsernameError('O username deve conter pelo menos 3 letras.');
  }

  if (/^[0-9]+$/.test(normalized)) {
    throw createUsernameError('Username cannot consist only of numbers.');
  }

  if (/^[._]+$/.test(normalized)) {
    throw createUsernameError('Username cannot consist only of periods and/or underscores.');
  }

  if (/^[0-9._]+$/.test(normalized)) {
    throw createUsernameError('Username cannot consist only of numbers, periods, and underscores.');
  }

  return normalized;
};
