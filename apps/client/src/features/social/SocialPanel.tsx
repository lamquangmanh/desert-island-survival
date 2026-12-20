import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Socket } from "socket.io-client";
import { apiRequest, asRecord, type Account } from "../../shared/api/http";
import { emitWithAck, type ChatMessage, type PublicPlayer } from "../../shared/api/realtime";
import {
  parseMessage,
  parseMessages,
  parseOverview,
  type ReportReason,
  type SocialOverview,
} from "./social-api";
import { errorText } from "../../shared/errors/translate-error";
import "./social.css";

type Tab = "world" | "friends" | "direct";

const EMPTY_OVERVIEW: SocialOverview = {
  friends: [],
  incoming: [],
  outgoing: [],
  blocked: [],
  muted: [],
};

const REPORT_REASONS: ReportReason[] = [
  "spam",
  "harassment",
  "inappropriate",
  "other",
];

const MESSAGE_LIMIT = 100;

interface ReportDraft {
  player: PublicPlayer;
  messageId?: string;
  reason: ReportReason;
  details: string;
}

interface SocialPanelProps {
  account: Account;
  socket: Socket | null;
  status: "connecting" | "online" | "offline";
}

export function SocialPanel({ account, socket, status }: SocialPanelProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("world");
  const [world, setWorld] = useState<ChatMessage[]>([]);
  const [direct, setDirect] = useState<Record<string, ChatMessage[]>>({});
  const [conversation, setConversation] = useState<string | null>(null);
  const [overview, setOverview] = useState<SocialOverview>(EMPTY_OVERVIEW);
  const [unread, setUnread] = useState({ world: 0, direct: 0 });
  const [draft, setDraft] = useState("");
  const [friendName, setFriendName] = useState("");
  const [report, setReport] = useState<ReportDraft | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const viewRef = useRef({ open, tab, conversation });
  useEffect(() => {
    viewRef.current = { open, tab, conversation };
  }, [open, tab, conversation]);
  const listRef = useRef<HTMLOListElement>(null);

  const refreshOverview = useCallback(async () => {
    try {
      setOverview(await apiRequest("/social/overview", parseOverview));
    } catch (refreshError: unknown) {
      setError(errorText(refreshError));
    }
  }, []);

  const refreshWorld = useCallback(async () => {
    try {
      setWorld(await apiRequest("/social/chat/world", parseMessages));
    } catch (refreshError: unknown) {
      setError(errorText(refreshError));
    }
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const onConnect = () => {
      void refreshOverview();
      void refreshWorld();
    };
    const onWorld = (value: unknown) => {
      const message = parseMessage(value);
      setWorld((current) =>
        current.some((item) => item.id === message.id)
          ? current
          : [...current, message].slice(-MESSAGE_LIMIT),
      );
      const view = viewRef.current;
      if (
        message.sender.accountId !== account.id &&
        !(view.open && view.tab === "world")
      ) {
        setUnread((current) => ({ ...current, world: current.world + 1 }));
      }
    };
    const onDirect = (value: unknown) => {
      const message = parseMessage(value);
      const otherId =
        message.sender.accountId === account.id
          ? (message.recipientId ?? "")
          : message.sender.accountId;
      setDirect((current) => {
        const thread = current[otherId] ?? [];
        if (thread.some((item) => item.id === message.id)) return current;
        return {
          ...current,
          [otherId]: [...thread, message].slice(-MESSAGE_LIMIT),
        };
      });
      const view = viewRef.current;
      if (
        message.sender.accountId !== account.id &&
        !(view.open && view.tab === "direct" && view.conversation === otherId)
      ) {
        setUnread((current) => ({ ...current, direct: current.direct + 1 }));
      }
    };
    const onHidden = (value: unknown) => {
      const messageId = asRecord(value)?.messageId;
      if (typeof messageId !== "string") return;
      setWorld((current) => current.filter((item) => item.id !== messageId));
      setDirect((current) =>
        Object.fromEntries(
          Object.entries(current).map(([id, thread]) => [
            id,
            thread.filter((item) => item.id !== messageId),
          ]),
        ),
      );
    };
    const onPresence = (value: unknown) => {
      const record = asRecord(value);
      if (
        typeof record?.accountId !== "string" ||
        typeof record.online !== "boolean"
      ) {
        return;
      }
      const { accountId, online } = record;
      setOverview((current) => ({
        ...current,
        friends: current.friends.map((friend) =>
          friend.accountId === accountId ? { ...friend, online } : friend,
        ),
      }));
    };
    const onSocialUpdate = () => void refreshOverview();

    socket.on("connect", onConnect);
    socket.on("chat:world:message", onWorld);
    socket.on("chat:direct:message", onDirect);
    socket.on("chat:hidden", onHidden);
    socket.on("presence:update", onPresence);
    socket.on("social:update", onSocialUpdate);
    if (socket.connected) onConnect();
    return () => {
      socket.off("connect", onConnect);
      socket.off("chat:world:message", onWorld);
      socket.off("chat:direct:message", onDirect);
      socket.off("chat:hidden", onHidden);
      socket.off("presence:update", onPresence);
      socket.off("social:update", onSocialUpdate);
    };
  }, [socket, account.id, refreshOverview, refreshWorld]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [world, direct, tab, conversation, open]);

  async function openConversation(accountId: string): Promise<void> {
    setTab("direct");
    setConversation(accountId);
    setUnread((current) => ({ ...current, direct: 0 }));
    try {
      const history = await apiRequest(
        `/social/chat/direct/${accountId}`,
        parseMessages,
      );
      setDirect((current) => ({ ...current, [accountId]: history }));
    } catch (historyError: unknown) {
      setError(errorText(historyError));
    }
  }

  async function send(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!socket?.connected || draft.trim().length === 0) return;
    setError("");
    try {
      if (tab === "direct" && conversation) {
        await emitWithAck(socket, "chat:direct", {
          toAccountId: conversation,
          body: draft,
        });
      } else {
        await emitWithAck(socket, "chat:world", { body: draft });
      }
      setDraft("");
    } catch (sendError: unknown) {
      setError(errorText(sendError));
    }
  }

  async function socialAction(
    path: string,
    method: "POST" | "DELETE",
    success: string,
    body?: object,
  ): Promise<void> {
    setError("");
    setNotice("");
    try {
      setOverview(
        await apiRequest(`/social${path}`, parseOverview, {
          method,
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
      setNotice(success);
      if (path.startsWith("/mutes") || path.startsWith("/blocks")) {
        void refreshWorld();
      }
    } catch (actionError: unknown) {
      setError(errorText(actionError));
    }
  }

  async function submitFriendRequest(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    const username = friendName.trim();
    if (!username) return;
    await socialAction("/friends/requests", "POST", t("social.requestSent"), {
      username,
    });
    setFriendName("");
  }

  async function submitReport(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (!report) return;
    setError("");
    try {
      const result = await apiRequest(
        "/social/reports",
        (value) => ({ messageHidden: asRecord(value)?.messageHidden === true }),
        {
          method: "POST",
          body: JSON.stringify({
            accountId: report.player.accountId,
            ...(report.messageId ? { messageId: report.messageId } : {}),
            reason: report.reason,
            ...(report.details.trim() ? { details: report.details.trim() } : {}),
          }),
        },
      );
      setReport(null);
      setNotice(
        result.messageHidden
          ? t("social.reportHidden")
          : t("social.reportSent"),
      );
    } catch (reportError: unknown) {
      setError(errorText(reportError));
    }
  }

  const friendById = new Map(
    overview.friends.map((friend) => [friend.accountId, friend]),
  );
  const activeFriend = conversation ? friendById.get(conversation) : undefined;
  const messages =
    tab === "direct" && conversation ? (direct[conversation] ?? []) : world;
  const totalUnread = unread.world + unread.direct + overview.incoming.length;

  if (!open) {
    return (
      <button
        className="social-toggle"
        type="button"
        onClick={() => {
          setOpen(true);
          if (tab === "world") {
            setUnread((current) => ({ ...current, world: 0 }));
          }
        }}
      >
        <span className={`status-dot ${status === "online" ? "is-live" : ""}`} />
        {t("social.title")}
        {totalUnread > 0 && <span className="badge">{totalUnread}</span>}
      </button>
    );
  }

  return (
    <aside className="social-panel" aria-label={t("social.title")}>
      <header className="social-header">
        <div className="social-tabs" role="tablist">
          {(
            [
              ["world", t("social.tabs.world"), unread.world],
              ["friends", t("social.tabs.friends"), overview.incoming.length],
              ["direct", t("social.tabs.direct"), unread.direct],
            ] as Array<[Tab, string, number]>
          ).map(([value, label, count]) => (
            <button
              aria-selected={tab === value}
              className={tab === value ? "is-active" : ""}
              key={value}
              onClick={() => {
                setTab(value);
                if (value === "world") {
                  setUnread((current) => ({ ...current, world: 0 }));
                }
                if (value === "direct") {
                  setUnread((current) => ({ ...current, direct: 0 }));
                }
              }}
              role="tab"
              type="button"
            >
              {label}
              {count > 0 && <span className="badge">{count}</span>}
            </button>
          ))}
        </div>
        <button
          aria-label={t("social.collapse")}
          className="refresh-button"
          onClick={() => setOpen(false)}
          type="button"
        >
          ×
        </button>
      </header>

      {status !== "online" && (
        <p className="social-status">
          {status === "connecting"
            ? t("social.connecting")
            : t("social.reconnecting")}
        </p>
      )}
      {error && (
        <p className="social-error" role="alert">
          {error}
        </p>
      )}
      {notice && !error && (
        <p className="social-notice" role="status">
          {notice}
        </p>
      )}

      {report && (
        <form className="report-form" onSubmit={(event) => void submitReport(event)}>
          <strong>{t("social.reportTitle", { name: report.player.characterName })}</strong>
          <select
            value={report.reason}
            onChange={(event) =>
              setReport({ ...report, reason: event.target.value as ReportReason })
            }
          >
            {REPORT_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {t(`social.reasons.${reason}`)}
              </option>
            ))}
          </select>
          <input
            maxLength={500}
            placeholder={t("social.reportDetails")}
            value={report.details}
            onChange={(event) =>
              setReport({ ...report, details: event.target.value })
            }
          />
          <div className="row-actions">
            <button className="chip-button is-danger" type="submit">
              {t("social.sendReport")}
            </button>
            <button
              className="chip-button"
              type="button"
              onClick={() => setReport(null)}
            >
              {t("social.cancel")}
            </button>
          </div>
        </form>
      )}

      {tab === "friends" ? (
        <div className="friends-view">
          <form
            className="inline-form"
            onSubmit={(event) => void submitFriendRequest(event)}
          >
            <input
              aria-label={t("social.friendUsername")}
              maxLength={24}
              pattern="[A-Za-z0-9_]{3,24}"
              placeholder={t("social.usernamePlaceholder")}
              value={friendName}
              onChange={(event) => setFriendName(event.target.value)}
            />
            <button className="chip-button" type="submit">
              {t("social.addFriend")}
            </button>
          </form>
          <PlayerSection title={t("social.incoming")} players={overview.incoming}>
            {(player) => (
              <>
                <button
                  className="chip-button"
                  type="button"
                  onClick={() =>
                    void socialAction(
                      `/friends/${player.accountId}/accept`,
                      "POST",
                      t("social.accepted"),
                    )
                  }
                >
                  {t("social.accept")}
                </button>
                <button
                  className="chip-button"
                  type="button"
                  onClick={() =>
                    void socialAction(
                      `/friends/${player.accountId}`,
                      "DELETE",
                      t("social.declined"),
                    )
                  }
                >
                  {t("social.decline")}
                </button>
              </>
            )}
          </PlayerSection>
          <PlayerSection title={t("social.friends")} players={overview.friends}>
            {(player) => (
              <>
                <button
                  className="chip-button"
                  type="button"
                  onClick={() => void openConversation(player.accountId)}
                >
                  {t("social.message")}
                </button>
                <button
                  className="chip-button"
                  type="button"
                  onClick={() =>
                    void socialAction(
                      `/friends/${player.accountId}`,
                      "DELETE",
                      t("social.removed"),
                    )
                  }
                >
                  {t("social.remove")}
                </button>
              </>
            )}
          </PlayerSection>
          <PlayerSection title={t("social.outgoing")} players={overview.outgoing}>
            {(player) => (
              <button
                className="chip-button"
                type="button"
                onClick={() =>
                  void socialAction(
                    `/friends/${player.accountId}`,
                    "DELETE",
                    t("social.requestCancelled"),
                  )
                }
              >
                {t("social.cancel")}
              </button>
            )}
          </PlayerSection>
          <PlayerSection title={t("social.muted")} players={overview.muted}>
            {(player) => (
              <button
                className="chip-button"
                type="button"
                onClick={() =>
                  void socialAction(
                    `/mutes/${player.accountId}`,
                    "DELETE",
                    t("social.unmuted"),
                  )
                }
              >
                {t("social.unmute")}
              </button>
            )}
          </PlayerSection>
          <PlayerSection title={t("social.blocked")} players={overview.blocked}>
            {(player) => (
              <button
                className="chip-button"
                type="button"
                onClick={() =>
                  void socialAction(
                    `/blocks/${player.accountId}`,
                    "DELETE",
                    t("social.unblocked"),
                  )
                }
              >
                {t("social.unblock")}
              </button>
            )}
          </PlayerSection>
        </div>
      ) : (
        <>
          {tab === "direct" && (
            <div className="conversation-picker">
              {overview.friends.length === 0 ? (
                <p className="social-status">
                  {t("social.friendsOnly")}
                </p>
              ) : (
                overview.friends.map((friend) => (
                  <button
                    className={`chip-button ${conversation === friend.accountId ? "is-active" : ""}`}
                    key={friend.accountId}
                    onClick={() => void openConversation(friend.accountId)}
                    type="button"
                  >
                    <span
                      className={`status-dot ${friend.online ? "is-live" : ""}`}
                    />
                    {friend.characterName}
                  </button>
                ))
              )}
            </div>
          )}
          <ol className="chat-list" ref={listRef}>
            {messages.length === 0 && (
              <li className="social-status">
                {tab === "world"
                  ? t("social.worldEmpty")
                  : activeFriend
                    ? t("social.startConversation", { name: activeFriend.characterName })
                    : t("social.pickFriend")}
              </li>
            )}
            {messages.map((message) => {
              const mine = message.sender.accountId === account.id;
              return (
                <li className={mine ? "is-mine" : ""} key={message.id}>
                  <div className="chat-meta">
                    <strong title={`@${message.sender.username}`}>
                      {mine ? t("social.you") : message.sender.characterName}
                    </strong>
                    <time dateTime={message.createdAt}>
                      {new Date(message.createdAt).toLocaleTimeString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </div>
                  <p>{message.body}</p>
                  {!mine && (
                    <div className="row-actions">
                      {tab === "world" &&
                        !friendById.has(message.sender.accountId) && (
                          <button
                            className="chip-button"
                            type="button"
                            onClick={() =>
                              void socialAction(
                                "/friends/requests",
                                "POST",
                                t("social.requestSent"),
                                { username: message.sender.username },
                              )
                            }
                          >
                            {t("social.addFriend")}
                          </button>
                        )}
                      <button
                        className="chip-button"
                        type="button"
                        onClick={() =>
                          void socialAction(
                            `/mutes/${message.sender.accountId}`,
                            "POST",
                            t("social.mutedPlayer", { name: message.sender.characterName }),
                          )
                        }
                      >
                        {t("social.mute")}
                      </button>
                      <button
                        className="chip-button"
                        type="button"
                        onClick={() =>
                          void socialAction(
                            `/blocks/${message.sender.accountId}`,
                            "POST",
                            t("social.blockedPlayer", { name: message.sender.characterName }),
                          )
                        }
                      >
                        {t("social.block")}
                      </button>
                      <button
                        className="chip-button is-danger"
                        type="button"
                        onClick={() =>
                          setReport({
                            player: message.sender,
                            messageId: message.id,
                            reason: "spam",
                            details: "",
                          })
                        }
                      >
                        {t("social.report")}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {(tab === "world" || activeFriend) && (
            <form className="inline-form" onSubmit={(event) => void send(event)}>
              <input
                aria-label={
                  tab === "world" ? t("social.worldInput") : t("social.directInput")
                }
                disabled={status !== "online"}
                maxLength={280}
                placeholder={
                  tab === "world"
                    ? t("social.worldPlaceholder")
                    : t("social.directPlaceholder", { name: activeFriend?.characterName ?? "" })
                }
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button
                className="chip-button"
                disabled={status !== "online"}
                type="submit"
              >
                {t("social.send")}
              </button>
            </form>
          )}
        </>
      )}
    </aside>
  );
}

function PlayerSection<T extends PublicPlayer & { online?: boolean }>({
  title,
  players,
  children,
}: {
  title: string;
  players: T[];
  children: (player: T) => ReactNode;
}) {
  if (players.length === 0) return null;
  return (
    <section className="player-section">
      <h3>{title}</h3>
      <ul>
        {players.map((player) => (
          <li key={player.accountId}>
            <span className="player-name">
              {player.online !== undefined && (
                <span
                  className={`status-dot ${player.online ? "is-live" : ""}`}
                />
              )}
              {player.characterName}
              <small>@{player.username}</small>
            </span>
            <span className="row-actions">{children(player)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
