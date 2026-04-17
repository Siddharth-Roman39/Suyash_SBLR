import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

export const config = {
  port: process.env.PORT_NODE || 5001,
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/regime_backtest',
  jwtSecret: process.env.JWT_SECRET || 'fallback_secret',
};
