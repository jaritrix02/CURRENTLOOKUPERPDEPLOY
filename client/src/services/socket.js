import { io } from 'socket.io-client';

const configuredApiUrl = String(import.meta.env.VITE_API_URL || '').trim();
const SOCKET_URL = configuredApiUrl.replace(/\/api\/?$/, '') || window.location.origin;

export const socket = io(SOCKET_URL, {
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
});

export const connectSocket = (token) => {
    if (!socket.connected) {
        socket.auth = { token };
        socket.connect();
    }
};

export const disconnectSocket = () => {
    if (socket.connected) {
        socket.disconnect();
    }
};
