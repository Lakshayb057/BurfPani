import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@barf-pani/shared';

export type TypedGameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let activeSocket: TypedGameSocket | null = null;

export function connectSocket(token: string): TypedGameSocket {
  if (activeSocket) {
    activeSocket.disconnect();
    activeSocket = null;
  }

  activeSocket = io({
    auth: { token },
    transports: ['polling', 'websocket'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });

  return activeSocket;
}

export function getSocket(): TypedGameSocket | null {
  return activeSocket;
}

export function disconnectSocket(): void {
  if (activeSocket) {
    activeSocket.disconnect();
    activeSocket = null;
  }
}
