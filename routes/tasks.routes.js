import express from 'express';
import * as controller from '../controllers/tasks.controller.js';
import { validateTask, validateTaskQuery } from '../middleware/tasks.validation.js';
import { methodNotAllowed } from '../middleware/errors.js';

const router = express.Router();

router.route('/')
  .get(validateTaskQuery, controller.list)
  .post(validateTask('create'), controller.create)
  .all(methodNotAllowed('GET, HEAD, POST'));

router.route('/stats')
  .get(controller.stats)
  .all(methodNotAllowed('GET, HEAD'));

router.route('/:id')
  .get(controller.details)
  .put(validateTask('replace'), controller.replace)
  .patch(validateTask('patch'), controller.patch)
  .delete(controller.remove)
  .all(methodNotAllowed('GET, HEAD, PUT, PATCH, DELETE'));

export default router;
