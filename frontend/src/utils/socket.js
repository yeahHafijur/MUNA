import { io } from 'socket.io-client';

// Same-origin polling works through Vercel rewrites and keeps HttpOnly cookie auth.
export const socket = io({
    autoConnect: false, // We will manually connect when ChatScreen mounts
    withCredentials: true,
    transports: ['polling'],
    upgrade: false
});
