/**
 * socket.js — singleton Socket.io client instance.
 *
 * Import this anywhere in the frontend to get the same socket connection.
 * The socket connects lazily on first import.
 */
import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_API_URL_NODE || 'http://localhost:5001';

const socket = io(SOCKET_URL, {
  transports: ['websocket'],
  autoConnect: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 2000,
});

socket.on('connect',    () => console.log('[Socket] Connected:', socket.id));
socket.on('disconnect', () => console.log('[Socket] Disconnected'));
socket.on('connect_error', (err) => console.warn('[Socket] Connection error:', err.message));

export default socket;
