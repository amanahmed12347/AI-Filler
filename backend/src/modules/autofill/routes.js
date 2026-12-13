import { Router } from 'express';
import { AiError } from '../../ai/errors.js';
import { respond } from '../../utils/response.js';
import { fail, wrongMethod } from '../profile/routes.js';
import { buildContext } from './context.js';
import { validateAnalysis } from './fields.js';
import { buildPrompt, localMapping, parseMappings, unavailable } from './mappings.js';
import { isDirectExtensionRequest } from '../../config/extension-origin.js';

export function autofillRoutes(store, origin, ai) {
  const router = Router();

  router.route('/health')
    .get((_req, res) => {
      const { state, provider, model, priority } = ai.readiness();
      return respond(res, 200, 'Autofill configuration checked.', {
        available: true, configuration: state, provider: provider ?? null, model: model ?? null, ...(priority ? { priority, localMatching: true } : {}),
      });
    })
    .all(wrongMethod('GET, HEAD, OPTIONS'));

  router.route('/analyze')
    .post(async (req, res) => {
      const extension = isDirectExtensionRequest(req);
      if (req.get('Origin') !== origin && !extension) fail(403, 'Request origin is not allowed.');
      if (!req.is('application/json')) fail(415, 'Content type must be application/json.');
      if (extension && Object.hasOwn(req.body ?? {}, 'authorization') && req.body.authorization?.consent !== true) {
        fail(403, 'Explicit provider authorization is required.');
      }
      const { fields, authorization } = validateAnalysis(req.body);
      const items = await buildContext(store, fields);
      const local = new Map(items.map(item => [item.field.fieldId, localMapping(item)]));
      const pending = items.filter(item => !local.get(item.field.fieldId));
      let provider = null;
      let providerError;
      const readiness = pending.length && authorization?.consent === true ? ai.readiness() : null;
      if (readiness?.priority && readiness.state !== 'configured') providerError = 'AI_CONFIGURATION';
      else if (readiness) {
        if (readiness.state !== 'configured') fail(503, 'AI provider configuration is unavailable.');
        if (readiness.provider !== authorization.provider || readiness.model !== authorization.model) {
          fail(403, 'Authorize the selected autofill provider and model.');
        }

        const controller = new AbortController();
        const cancel = () => controller.abort();
        res.once('close', cancel);
        if (res.destroyed) cancel();
        try {
          const response = await ai.generate({ ...buildPrompt(pending), signal: controller.signal, authorization });
          for (const [id, mapping] of parseMappings(response.json, pending)) local.set(id, mapping);
          provider = response.provider ?? readiness.provider;
          providerError = response.primaryError;
        } catch (error) {
          if (!(error instanceof AiError)) throw error;
          if (!readiness.priority || error.code === 'AI_CANCELLED') fail(error.suggestedHttpStatus, error.message);
          providerError = error.code;
        } finally {
          res.off('close', cancel);
        }
      }
      const mappings = fields.map(field => local.get(field.fieldId) ??
        unavailable(field, 'NOT_AVAILABLE', provider ? 'The provider returned no mapping for this field.'
          : providerError ? 'External AI was unavailable for this request.'
            : pending.some(item => item.field.fieldId === field.fieldId)
              ? 'No exact saved-field mapping. Authorize AI review or complete the saved value.'
              : 'No permitted saved information was available.'));
      return respond(res, 200, 'Autofill analysis completed.', { mappings, provider, ...(providerError ? { providerError } : {}) });
    })
    .all(wrongMethod('POST, OPTIONS'));

  return router;
}
