import express from 'express';
import cors from 'cors';
import { logger } from './middleware/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import routes from './routes/index.js';

const app = express();

app.use(express.json());
app.use(cors());
app.use(logger);

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
