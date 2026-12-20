import { Injectable } from '@nestjs/common';
import { tooManyRequests } from '../common/api-error';
import { GameClock } from '../game/game-clock';

const DUPLICATE_WINDOW_MS = 30_000;

/** Per-account sliding-window limits for realtime events (single replica). */
@Injectable()
export class ChatRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly lastMessages = new Map<
    string,
    { body: string; at: number }
  >();

  constructor(private readonly clock: GameClock) {}

  consume(key: string, limit: number, windowMs: number): void {
    const now = this.clock.now();
    const recent = (this.hits.get(key) ?? []).filter(
      (at) => now - at < windowMs,
    );
    if (recent.length >= limit) {
      const retrySeconds = Math.ceil((windowMs - (now - recent[0])) / 1000);
      this.hits.set(key, recent);
      throw tooManyRequests('RATE_LIMITED', 'Sending too fast.', {
        seconds: retrySeconds,
      });
    }
    recent.push(now);
    this.hits.set(key, recent);
  }

  rejectDuplicate(key: string, body: string): void {
    const now = this.clock.now();
    const last = this.lastMessages.get(key);
    if (
      last &&
      last.body.toLocaleLowerCase() === body.toLocaleLowerCase() &&
      now - last.at < DUPLICATE_WINDOW_MS
    ) {
      throw tooManyRequests(
        'DUPLICATE_MESSAGE',
        'The same message was sent repeatedly.',
      );
    }
    this.lastMessages.set(key, { body, at: now });
  }
}
