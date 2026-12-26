import express from 'express';
import { fileURLToPath } from 'node:url';
import taskRoutes from './routes/tasks.routes.js';
import { requestLogger } from './middleware/logger.js';
import { notFound, errorHandler } from './middleware/errors.js';

const publicDir = fileURLToPath(new URL('./public/', import.meta.url));
const app = express();
app.disable('x-powered-by');
app.use(requestLogger);
app.use(express.json());
app.use('/api/tasks', taskRoutes);
app.use(express.static(publicDir, { index: false }));
app.get('/', (req, res) => res.sendFile(fileURLToPath(new URL('./public/index.html', import.meta.url))));
app.use(notFound);
app.use(errorHandler);

export default app;
