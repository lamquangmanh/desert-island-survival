import { useEffect, useMemo, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { connectRealtime } from "./realtime";

export type RealtimeStatus = "connecting" | "online" | "offline";

/** Owns the authenticated Socket.IO connection for the signed-in account. */
export function useRealtimeSocket(accountId: string | undefined) {
  const [connection, setConnection] = useState<{ socket: Socket | null; status: RealtimeStatus }>({
    socket: null,
    status: "connecting",
  });
  const socketRef = useRef<Socket | null>(null);
  const socket = useMemo(
    () => (accountId ? connectRealtime() : null),
    [accountId],
  );

  useEffect(() => {
    if (!socket) return;
    socketRef.current = socket;
    const online = () => setConnection({ socket, status: "online" });
    const offline = () => setConnection({ socket, status: "offline" });
    socket.on("connect", online);
    socket.on("disconnect", offline);
    socket.on("connect_error", offline);
    socket.connect();
    return () => {
      socket.off("connect", online);
      socket.off("disconnect", offline);
      socket.off("connect_error", offline);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [socket]);

  const status = connection.socket === socket ? connection.status : "connecting";
  return { socket, socketRef, status };
}
