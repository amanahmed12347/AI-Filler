import { AiError } from '../../../ai/errors.js';
import { fail, id, revision, send, wrongMethod } from '../../profile/routes.js';
import { createResumeWorkflow } from './workflow.js';

export function mountExtractionRoutes(router, store, origin, files, ai) {
  const workflow = createResumeWorkflow(store, files, ai);

  function authorize(req) {
    if (req.get('Origin') !== origin) fail(403, 'Request origin is not allowed.');
    if (!req.is('application/json')) fail(415, 'Content type must be application/json.');
    if (!req.body || Object.getPrototypeOf(req.body) !== Object.prototype) fail(400, 'Expected a JSON object.');
  }

  router.route('/:id/parse')
    .post(async (req, res) => {
      authorize(req);
      const controller = new AbortController();
      const cancel = () => controller.abort();
      res.once('close', cancel);
      try {
        const result = await workflow.parse(id(req), req.body, controller.signal);
        return send(res, 200, result.mode === 'preview' ? 'Resume preview prepared.' : 'Resume draft prepared.',
          result, result.revision);
      } catch (error) {
        if (error instanceof AiError) fail(error.suggestedHttpStatus, error.message);
        throw error;
      } finally {
        res.off('close', cancel);
      }
    })
    .all(wrongMethod('POST, OPTIONS'));

  router.route('/:id/apply-extracted-data')
    .post(async (req, res) => {
      authorize(req);
      const result = await workflow.apply(id(req), req.body, revision(req));
      return send(res, 200, 'Approved resume data processed.', result, result.revision);
    })
    .all(wrongMethod('POST, OPTIONS'));
}
