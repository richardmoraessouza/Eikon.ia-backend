import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

dotenv.config({
  path: path.join(moduleDir, '.env'),
  quiet: true
});

process.env.NODE_ENV ||= 'development';
