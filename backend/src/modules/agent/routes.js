import { Router } from 'express';
import { AiError } from '../../ai/errors.js';
import { respond } from '../../utils/response.js';
import { fail, wrongMethod } from '../profile/routes.js';
import { assistantChat } from './assistant.js';
import { isDirectExtensionRequest } from '../../config/extension-origin.js';

export function agentRoutes(store, origin, ai) {
  const router = Router();
  router.route('/health')
    .get((_req, res) => {
      const { state, provider, model, priority } = ai.readiness();
      return respond(res, 200, 'Assistant configuration checked.', {
        available: true, configuration: state, provider: provider ?? null, model: model ?? null, ...(priority ? { priority, localMatching: true } : {}),
      });
    })
    .all(wrongMethod('GET, HEAD, OPTIONS'));

  router.route('/chat')
    .post(async (req, res) => {
      if (req.get('Origin') !== origin && !isDirectExtensionRequest(req)) fail(403, 'Request origin is not allowed.');
      if (!req.is('application/json')) fail(415, 'Content type must be application/json.');
      const controller = new AbortController();
      const disconnect = () => controller.abort();
      res.once('close', disconnect);
      if (res.destroyed) disconnect();
      try {
        const result = await assistantChat(store, ai, req.body, controller.signal);
        return respond(res, 200, 'Assistant response prepared.', result);
      } catch (error) {
        if (error instanceof AiError) fail(error.suggestedHttpStatus, error.message);
        throw error;
      } finally {
        res.off('close', disconnect);
      }
    })
    .all(wrongMethod('POST, OPTIONS'));
  return router;
}
