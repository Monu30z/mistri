import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { api, tokenStore } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const SocketCtx = createContext({ socket: null, unread: 0, online: new Set(), addOnline() {}, refreshUnread() {} });
export const useSocket = () => useContext(SocketCtx);

/** One WebSocket connection per signed-in user, shared by the whole app. */
export function SocketProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [socket, setSocket] = useState(null);
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState(() => new Set());

  const refreshUnread = useCallback(() => {
    api('/chat/unread').then((d) => setUnread(d.count)).catch(() => {});
  }, []);

  const addOnline = useCallback((ids) => setOnline((prev) => new Set([...prev, ...ids])), []);

  const userId = user?._id;
  useEffect(() => {
    if (!userId) {
      setSocket(null);
      setUnread(0);
      return undefined;
    }
    const s = io(import.meta.env.VITE_SOCKET_URL || undefined, {
      auth: { token: tokenStore.get() },
      transports: ['websocket', 'polling'],
    });
    setSocket(s);
    refreshUnread();

    s.on('booking:update', (n) => toast(n.message, 'info'));
    s.on('message:new', (m) => {
      if (m.sender !== userId) setUnread((c) => c + 1);
    });
    s.on('presence', ({ userId: id, online: isOn }) =>
      setOnline((prev) => {
        const next = new Set(prev);
        if (isOn) next.add(id);
        else next.delete(id);
        return next;
      })
    );
    return () => s.disconnect();
  }, [userId, refreshUnread, toast]);

  const value = useMemo(
    () => ({ socket, unread, online, addOnline, refreshUnread }),
    [socket, unread, online, addOnline, refreshUnread]
  );
  return <SocketCtx.Provider value={value}>{children}</SocketCtx.Provider>;
}
