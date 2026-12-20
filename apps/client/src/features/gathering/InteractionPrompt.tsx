import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  itemName,
  placeLabel,
  resourceLabel,
  resourceVerb,
} from "../../i18n/game-text";
import {
  RESOURCE_KINDS,
  type ResourceNode,
} from "../../shared/game-data/world-layout";
import type { PlacedAction } from "../quests/placement";
import { requiresChoiceReview } from "../quests/quest-actions";
import type { GatherChannel } from "./channel";
import { isCraftChannel } from "./channel";
import "./gathering.css";

interface InteractionPromptProps {
  channel: GatherChannel | null;
  nearbyAction: PlacedAction | undefined;
  nearbyNode: ResourceNode | undefined;
  handItem: string | null;
  onCancelChannel: () => void;
}

function ChannelPrompt({ channel, onCancel }: { channel: GatherChannel; onCancel: () => void }) {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(channel.startedAt);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), 100);
    return () => window.clearInterval(timer);
  }, []);
  const remaining = Math.min(channel.duration, Math.max(0, channel.duration - (now - channel.startedAt)));
  const seconds = (Math.ceil(remaining / 100) / 10).toLocaleString(i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <div className={`interaction-prompt is-channel ${isCraftChannel(channel.action) ? "is-crafting" : ""}`} role="status">
      <span>
        <small>{t("hud.inProgress")}</small>
        {channel.label}
        <small aria-live="off">{t("hud.gatherRemaining", { seconds })}</small>
        <span className="channel-track">
          <span style={{ animationDuration: `${channel.duration}ms` }} />
        </span>
        {isCraftChannel(channel.action) && <button type="button" onClick={onCancel}>{t("hud.cancelCraft")}</button>}
      </span>
    </div>
  );
}

/** "Press E" prompt for the nearest objective or resource, or a progress bar. */
export function InteractionPrompt({
  channel,
  nearbyAction,
  nearbyNode,
  handItem,
  onCancelChannel,
}: InteractionPromptProps) {
  const { t } = useTranslation();

  if (channel) {
    return <ChannelPrompt channel={channel} onCancel={onCancelChannel} />;
  }
  if (nearbyAction) {
    const needsChoice = requiresChoiceReview(nearbyAction);
    return (
      <div className="interaction-prompt" role="status">
        <kbd>E</kbd>
        <span>
          <small>{nearbyAction.point ? placeLabel(nearbyAction.point) : null}</small>
          {needsChoice ? t("hud.openChoice") : nearbyAction.label}
          {nearbyAction.target === "q30_warning" && <small>{nearbyAction.detail}</small>}
        </span>
      </div>
    );
  }
  if (!nearbyNode) return null;

  const kind = RESOURCE_KINDS[nearbyNode.kind];
  const missingTool = kind.tool && handItem !== kind.tool ? itemName(kind.tool) : null;
  return (
    <div
      className={`interaction-prompt ${missingTool ? "is-blocked" : ""}`}
      role="status"
    >
      <kbd>E</kbd>
      <span>
        <small>
          {resourceLabel(nearbyNode.kind)} · +
          {Object.entries(kind.yields)
            .map(([item, amount]) => t("hud.yield", { amount, item: itemName(item) }))
            .join(", ")}
        </small>
        {missingTool
          ? t("hud.needsTool", { tool: missingTool })
          : resourceVerb(nearbyNode.kind)}
      </span>
    </div>
  );
}
