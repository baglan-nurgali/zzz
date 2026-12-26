import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const logFile = process.env.LOG_FILE || fileURLToPath(new URL('../logs/requests.log', import.meta.url));

export function requestLogger(req, res, next) {
  req.requestId = randomUUID();
  res.set('X-Request-Id', req.requestId);
  const start = Date.now();
  res.on('finish', async () => {
    const line = `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms ${req.requestId}`;
    console.log(line);
    try {
      await mkdir(path.dirname(logFile), { recursive: true });
      await appendFile(logFile, line + '\n', 'utf8');
    } catch (err) {
      console.error('Failed to write request log:', err);
    }
  });
  next();
}
