import { asRecord } from "../../shared/api/http";
import i18n from "../../i18n";
import type { ChatMessage, PublicPlayer } from "../../shared/api/realtime";

export interface FriendView extends PublicPlayer {
  online: boolean;
}

export interface SocialOverview {
  friends: FriendView[];
  incoming: PublicPlayer[];
  outgoing: PublicPlayer[];
  blocked: PublicPlayer[];
  muted: PublicPlayer[];
}

export type ReportReason = "spam" | "harassment" | "inappropriate" | "other";


function parsePlayer(value: unknown): PublicPlayer {
  const record = asRecord(value);
  if (
    typeof record?.accountId !== "string" ||
    typeof record.username !== "string" ||
    typeof record.characterName !== "string"
  ) {
    throw new Error(i18n.t("errors.invalidSocial"));
  }
  return {
    accountId: record.accountId,
    username: record.username,
    characterName: record.characterName,
  };
}

function parsePlayers(value: unknown): PublicPlayer[] {
  if (!Array.isArray(value)) throw new Error(i18n.t("errors.invalidSocial"));
  return value.map(parsePlayer);
}

export function parseOverview(value: unknown): SocialOverview {
  const record = asRecord(value);
  if (!record || !Array.isArray(record.friends)) throw new Error(i18n.t("errors.invalidSocial"));
  return {
    friends: record.friends.map((friend) => {
      const online = asRecord(friend)?.online;
      if (typeof online !== "boolean") throw new Error(i18n.t("errors.invalidSocial"));
      return { ...parsePlayer(friend), online };
    }),
    incoming: parsePlayers(record.incoming),
    outgoing: parsePlayers(record.outgoing),
    blocked: parsePlayers(record.blocked),
    muted: parsePlayers(record.muted),
  };
}

export function parseMessage(value: unknown): ChatMessage {
  const record = asRecord(value);
  if (
    typeof record?.id !== "string" ||
    (record.channel !== "world" && record.channel !== "direct") ||
    typeof record.body !== "string" ||
    typeof record.createdAt !== "string" ||
    (record.recipientId !== null && typeof record.recipientId !== "string")
  ) {
    throw new Error(i18n.t("errors.invalidSocial"));
  }
  return {
    id: record.id,
    channel: record.channel,
    sender: parsePlayer(record.sender),
    recipientId: record.recipientId,
    body: record.body,
    createdAt: record.createdAt,
  };
}

export function parseMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) throw new Error(i18n.t("errors.invalidSocial"));
  return value.map(parseMessage);
}
