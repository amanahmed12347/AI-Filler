import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { profileRoutes, profileError } from './modules/profile/routes.js';
import { preferenceRoutes } from './modules/profile/preferences.js';
import { resumeRoutes } from './modules/resumes/routes.js';
import { createAiService } from './ai/service.js';
import { autofillRoutes } from './modules/autofill/routes.js';
import { agentRoutes } from './modules/agent/routes.js';
import { respond } from './utils/response.js';
import { isDirectExtensionRequest } from './config/extension-origin.js';

const bodyErrors = {
  'entity.parse.failed': [400, 'Malformed JSON.'],
  'entity.too.large': [413, 'Request body is too large.'],
  'charset.unsupported': [415, 'Unsupported character set.'],
  'encoding.unsupported': [415, 'Unsupported content encoding.'],
  'request.size.invalid': [400, 'Invalid request body size.'],
};

export function createApp({ config, isDatabaseReady, persistence, photos, resumes, ai = createAiService() }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const host = req.get('Host')?.split(':');
    if (host?.[0] !== config.host || host.length !== 2 || !/^\d+$/.test(host[1])) {
      return respond(res, 403, 'Request host is not allowed.');
    }
    const origin = req.get('Origin');
    if (origin !== undefined && origin !== config.frontendOrigin && !isDirectExtensionRequest(req)) {
      return respond(res, 403, 'Request origin is not allowed.');
    }
    return next();
  });
  app.use(cors({
    origin: config.frontendOrigin,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'If-Match'],
    exposedHeaders: ['ETag'],
  }));
  app.use(express.json({ limit: '32kb', inflate: false }));

  app.get('/api/health', (_req, res) => respond(res, 200, 'Backend is running.'));
  app.get('/api/ready', async (_req, res) => {
    const ready = await isDatabaseReady();
    return respond(res, ready ? 200 : 503, ready ? 'Database is ready.' : 'Database is unavailable.', {
      database: ready ? 'ready' : 'unavailable',
    });
  });

  if (persistence) app.use('/api/profile',
    preferenceRoutes(persistence, config.frontendOrigin, photos),
    profileRoutes(persistence, config.frontendOrigin, photos, resumes), profileError);
  if (persistence && resumes) app.use('/api/resumes', resumeRoutes(persistence, config.frontendOrigin, resumes, ai), profileError);

  if (persistence) app.use('/api/autofill', autofillRoutes(persistence, config.frontendOrigin, ai), profileError);

  if (persistence) app.use('/api/agent', agentRoutes(persistence, config.frontendOrigin, ai), profileError);

  app.use((_req, res) => respond(res, 404, 'Route not found.'));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const [status, message] = Object.hasOwn(bodyErrors, error.type)
      ? bodyErrors[error.type]
      : [500, 'Internal server error.'];
    return respond(res, status, message);
  });
  return app;
}
