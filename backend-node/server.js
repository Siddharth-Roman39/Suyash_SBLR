import http from 'http';
import { Server } from 'socket.io';
import app from './src/app.js';
import { connectDB } from './src/config/db.js';
import { config } from './src/config/env.js';
import { registerStreamHandlers } from './src/services/stream.service.js';

// Connect Database
connectDB();

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

io.on('connection', (socket) => {
  // Register all subscribe/unsubscribe/disconnect handlers
  registerStreamHandlers(io, socket);
});

server.listen(config.port, () => {
  console.log(`Server running on port ${config.port}`);
});
