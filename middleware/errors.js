import { randomUUID } from 'node:crypto';

export class AppError extends Error {
  constructor(status, error, message = error) {
    super(message);
    this.status = status;
    this.label = error;
  }
}

export function notFound(req, res, next) {
  next(new AppError(404, 'Not Found', 'Route does not exist'));
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const requestId = req.requestId || randomUUID();
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Validation failed',
      details: [{ field: 'body', message: 'Invalid JSON' }],
      requestId
    });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.label, message: err.message, requestId });
  }
  console.error(`[${requestId}] Unexpected error:`, err);
  return res.status(500).json({ error: 'Internal Server Error', message: 'An unexpected error occurred', requestId });
}

export function methodNotAllowed(allow) {
  return (req, res, next) => {
    res.set('Allow', allow);
    next(new AppError(405, 'Method Not Allowed', `Method ${req.method} is not supported`));
  };
}
