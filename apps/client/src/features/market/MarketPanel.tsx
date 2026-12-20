import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Socket } from "socket.io-client";
import { itemName } from "../../i18n/game-text";
import { apiRequest, ApiError, asRecord, type GameSnapshot } from "../../shared/api/http";
import { emitWithAck } from "../../shared/api/realtime";
import { errorText } from "../../shared/errors/translate-error";
import { ITEMS } from "../../shared/game-data/items";
import { marketTutorialStep, parseMarket, parseMarketResult, type MarketOverview } from "./market-api";
import { HarborPresence } from "./HarborPresence";
import "./market.css";

interface Pending {
  path: string;
  body: Record<string, unknown>;
}

interface Props {
  accountId: string;
  characterName: string;
  snapshot: GameSnapshot;
  socket: Socket | null;
  onRefresh: () => Promise<void>;
  onClose: () => void;
}

function readPending(prefix: string): Pending[] {
  const pending: Pending[] = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key?.startsWith(prefix)) continue;
    const raw = localStorage.getItem(key);
    if (!raw) throw new Error("Invalid saved market request");
    const value = asRecord(JSON.parse(raw) as unknown);
    const body = asRecord(value?.body);
    if (!value || typeof value.path !== "string" ||
        !/^\/market\/(?:listings(?:\/[0-9a-f-]{36}\/(?:buy|cancel))?|npc-sales)$/.test(value.path) ||
        !body || typeof body.requestId !== "string" || key !== `${prefix}${body.requestId}`) {
      throw new Error("Invalid saved market request");
    }
    pending.push({ path: value.path, body });
  }
  return pending;
}

export function MarketPanel({ accountId, characterName, snapshot, socket, onRefresh, onClose }: Props) {
  const { t } = useTranslation();
  const prefix = `island.market.pending.${accountId}.`;
  const [overview, setOverview] = useState<MarketOverview | null>(null);
  const [initial] = useState(() => {
    try {
      return { pending: readPending(prefix), ready: true };
    } catch {
      return { pending: [], ready: false };
    }
  });
  const [pending, setPending] = useState<Pending[]>(initial.pending);
  const [storageReady, setStorageReady] = useState(initial.ready);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initial.ready ? "" : t("market.storageError"));
  const [loadError, setLoadError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [syncRetry, setSyncRetry] = useState(0);
  const [notice, setNotice] = useState<"saved" | "refundPending" | null>(null);
  const [item, setItem] = useState("wood");
  const [quantity, setQuantity] = useState(1);
  const [price, setPrice] = useState(10);
  const [hours, setHours] = useState(24);
  const loadRevision = useRef(0);

  async function load() {
    const revision = ++loadRevision.current;
    try {
      const next = await apiRequest("/market", parseMarket);
      if (revision === loadRevision.current) {
        setOverview(next);
        setLoadError("");
      }
    } catch (error: unknown) {
      if (revision === loadRevision.current) throw error;
    }
  }

  useEffect(() => {
    let active = true;
    let connection = 0;
    const refresh = () => void load().catch((error: unknown) => {
      if (active) setLoadError(errorText(error));
    });
    const subscribe = () => {
      if (!socket) return;
      const current = ++connection;
      void emitWithAck<unknown>(socket, "market:subscribe", {}).then((result) => {
        if (!active || current !== connection) return;
        if (asRecord(result)?.subscribed !== true) throw new Error(t("market.invalidResponse"));
        setSyncError("");
        refresh();
      }).catch((error: unknown) => {
        if (active && current === connection) setSyncError(errorText(error));
      });
    };
    const disconnect = () => { connection += 1; };
    refresh();
    socket?.on("market:changed", refresh);
    socket?.on("connect", subscribe);
    socket?.on("disconnect", disconnect);
    if (socket?.connected) subscribe();
    const onStorage = (event: StorageEvent) => {
      if (event.key && !event.key.startsWith(prefix)) return;
      try {
        setPending(readPending(prefix));
      } catch {
        setStorageReady(false);
        setMessage(t("market.storageError"));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      connection += 1;
      loadRevision.current += 1;
      socket?.off("market:changed", refresh);
      socket?.off("connect", subscribe);
      socket?.off("disconnect", disconnect);
      if (socket?.connected) socket.emit("market:unsubscribe", {});
      window.removeEventListener("storage", onStorage);
    };
  }, [prefix, socket, t, syncRetry]);

  async function run(operation: Pending) {
    setBusy(true);
    setMessage("");
    setNotice(null);
    try {
      const result = await apiRequest(operation.path, parseMarketResult, {
        method: "POST",
        body: JSON.stringify(operation.body),
      });
      localStorage.removeItem(`${prefix}${operation.body.requestId}`);
      setPending(readPending(prefix));
      await onRefresh();
      await load();
      setNotice(result.status.endsWith("_pending") ? "refundPending" : "saved");
    } catch (error: unknown) {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500 &&
          ![401, 408, 429].includes(error.status)) {
        try {
          localStorage.removeItem(`${prefix}${operation.body.requestId}`);
          setPending(readPending(prefix));
        } catch {
          setMessage(t("market.storageError"));
          setStorageReady(false);
          return;
        }
      }
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  function submit(path: string, body: Record<string, unknown>) {
    if (pending.length || busy || !storageReady) return;
    const operation = { path, body: { ...body, requestId: crypto.randomUUID() } };
    try {
      localStorage.setItem(`${prefix}${operation.body.requestId}`, JSON.stringify(operation));
      setPending(readPending(prefix));
      void run(operation);
    } catch {
      setMessage(t("market.storageError"));
      setStorageReady(false);
    }
  }

  function create(event: FormEvent) {
    event.preventDefault();
    submit("/market/listings", { item, quantity, price, hours });
  }

  const tradable = Object.entries(snapshot.state.inventory).filter(([id, count]) =>
    count > 0 && Object.hasOwn(ITEMS, id) && ["material", "supply"].includes(ITEMS[id].category));
  const disabled = busy || pending.length > 0 || !storageReady;
  const validQuantity = Number.isInteger(quantity) && quantity > 0 && quantity <= 9999;
  const tutorial = overview && marketTutorialStep(snapshot.state.flags, overview.own);
  return (
    <section className="market-panel" aria-label={t("market.title")}>
      <header><h2>{t("market.title")}</h2><button type="button" onClick={onClose}>{t("market.close")}</button></header>
      <p>{t("market.intro")}</p>
      {tutorial && <p role="status">{t(`market.tutorial.${tutorial}`)}</p>}
      <HarborPresence socket={socket} accountId={accountId} characterName={characterName} />
      {overview && <p>{t("market.balance", { balance: overview.balance })}</p>}
      {message && <p role="status">{message}</p>}
      {loadError && <p role="status">{loadError}</p>}
      {syncError && <p role="alert">
        {t("market.syncError", { error: syncError })}{" "}
        <button type="button" onClick={() => setSyncRetry((value) => value + 1)}>{t("market.syncRetry")}</button>
      </p>}
      {notice && <p role="status">{t(`market.${notice}`)}</p>}
      {pending.length > 0 && <p>{t("market.pending")} <button type="button" disabled={busy || !storageReady} onClick={() => void run(pending[0])}>{t("market.retry")}</button></p>}
      <h3>{t("market.create")}</h3>
      <form onSubmit={create} className="market-form">
        <label>{t("market.item")} <select value={item} onChange={(e) => setItem(e.target.value)}>
          {!tradable.some(([id]) => id === item) && <option value="">{t("market.chooseItem")}</option>}
          {tradable.map(([id, count]) => <option value={id} key={id}>{itemName(id)} ({count})</option>)}
        </select></label>
        <label>{t("market.quantity")} <input type="number" min="1" max="9999" required value={quantity} onChange={(e) => setQuantity(e.currentTarget.valueAsNumber)} /></label>
        <label>{t("market.price")} <input type="number" min="1" max="1000000000" required value={price} onChange={(e) => setPrice(e.currentTarget.valueAsNumber)} /></label>
        <label>{t("market.duration")} <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {[1, 24, 72].map((value) => <option key={value} value={value}>{t("market.hours", { count: value })}</option>)}
        </select></label>
        <button type="submit" disabled={disabled || !tradable.some(([id]) => id === item)}>{t("market.list")}</button>
      </form>
      {Number.isInteger(price) && price >= 1 && price <= 1_000_000_000 && <p>
        {t("market.feePreview", { fee: Math.max(1, Math.floor(price * 0.02)), net: price - Math.max(1, Math.floor(price * 0.02)) })}
      </p>}
      <h3>{t("market.npc")}</h3>
      <p>{t("market.npcHint")}</p>
      <div className="market-actions">{Object.entries(overview?.npcPrices ?? {}).map(([id, amount]) => (
        <button type="button" key={id} disabled={disabled || !validQuantity || (snapshot.state.inventory[id] ?? 0) < quantity}
          onClick={() => submit("/market/npc-sales", { item: id, quantity })}>
          {t("market.npcSell", { item: itemName(id), price: amount, count: quantity })}
        </button>
      ))}</div>
      <h3>{t("market.own")}</h3>
      {overview?.own.map((listing) => <div className="market-row" key={listing.id}>
        <span>{itemName(listing.item)} × {listing.quantity} · {listing.price} · {listing.status === "active" ? new Date(listing.expiresAt).toLocaleString() : t("market.refundPending")}</span>
        <button type="button" disabled={disabled} onClick={() => submit(`/market/listings/${listing.id}/cancel`, {})}>
          {listing.status === "active" ? t("market.cancel") : t("market.claim")}
        </button>
      </div>)}
      <h3>{t("market.available")}</h3>
      {overview?.listings.map((listing) => <div className="market-row" key={listing.id}>
        <span>{itemName(listing.item)} × {listing.quantity} · {t("market.total", { price: listing.price, fee: Math.max(1, Math.floor(listing.price * 0.02)) })}</span>
        <button type="button" disabled={disabled || listing.sellerId === accountId}
          onClick={() => {
            if (window.confirm(t("market.confirmBuy", { item: itemName(listing.item), count: listing.quantity, price: listing.price, fee: Math.max(1, Math.floor(listing.price * 0.02)) })))
              submit(`/market/listings/${listing.id}/buy`, {});
          }}>{t("market.buy")}</button>
      </div>)}
      <button type="button" onClick={() => void load().catch((error: unknown) => setLoadError(errorText(error)))} disabled={busy}>{t("market.refresh")}</button>
    </section>
  );
}
