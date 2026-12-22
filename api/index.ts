import { createApiApp } from '../src/server/createApiApp.js';

export const config = {
  maxDuration: 60,
};

const app = createApiApp();

export default app;
