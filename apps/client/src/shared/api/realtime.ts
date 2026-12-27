import { io, type Socket } from "socket.io-client";
import type { ErrorCode, ErrorParams } from "../game-data/error-codes";
import { ApiError, readErrorCode } from "./http";
import { SOCKET_PATH } from "./base-path";

export type Ack<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: ErrorCode; params?: ErrorParams };

export interface PublicPlayer {
  accountId: string;
  username: string;
  characterName: string;
}

export interface ChatMessage {
  id: string;
  channel: "world" | "direct";
  sender: PublicPlayer;
  recipientId: string | null;
  body: string;
  createdAt: string;
}

export interface MoveResult {
  accepted: boolean;
  x: number;
  z: number;
  stamina: number;
  staminaRevision: number;
  reason?: ErrorCode;
  coreCart?: { x: number; z: number };
  coreCartRevision?: number;
}

/**
 * Socket.IO uses the same HttpOnly session cookie as the REST API. The caller
 * connects explicitly so React effects own the connection lifecycle.
 */
export function connectRealtime(): Socket {
  return io({
    autoConnect: false,
    path: SOCKET_PATH,
    withCredentials: true,
    transports: ["websocket", "polling"],
  });
}

export async function emitWithAck<T>(
  socket: Socket,
  event: string,
  payload: unknown,
): Promise<T> {
  const ack = (await socket.timeout(5_000).emitWithAck(event, payload)) as Ack<T>;
  if (!ack.ok) {
    throw new ApiError(ack.error, 0, readErrorCode(ack.code), ack.params ?? {});
  }
  return ack.data;
}
