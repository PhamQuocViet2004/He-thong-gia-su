import React, { createContext, useContext, useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { useAuth } from "./auth";
import { useQueryClient } from "@tanstack/react-query";
import { getListMessagesQueryKey, getListNotificationsQueryKey, getListChannelsQueryKey, getListUsersQueryKey } from "@workspace/api-client-react";

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated || !user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    // Connect to the same host, which is proxied via Vite config to backend
    const newSocket = io({
      path: "/socket.io",
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
    });

    newSocket.on("connect", () => {
      setIsConnected(true);
      newSocket.emit("join", user.id);
    });

    newSocket.on("disconnect", () => {
      setIsConnected(false);
    });

    // Real-time events
    newSocket.on("new_message", (message: any) => {
      // Invalidate messages for that channel
      queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(message.channelId) });
      // Invalidate channels list to update last message and unread count
      queryClient.invalidateQueries({ queryKey: getListChannelsQueryKey() });
    });

    newSocket.on("new_notification", (notification: any) => {
      // Invalidate notifications
      queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
    });

    newSocket.on("user_status_change", (data: { userId: number, isOnline: boolean }) => {
      // Invalidate users list or specific queries
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListChannelsQueryKey() });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [isAuthenticated, user?.id, queryClient]);

  // Join channels when user joins or leaves channels
  // For simplicity, we just rely on "join" and the backend could have auto-joined them,
  // but let's expose socket if we need to emit "joinChannel" explicitly.

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
}
