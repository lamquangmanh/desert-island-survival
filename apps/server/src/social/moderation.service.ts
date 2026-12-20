import { Injectable } from '@nestjs/common';
import { badRequest } from '../common/api-error';
import { ConfigService } from '@nestjs/config';

export const MAX_CHAT_LENGTH = 280;

// Bidirectional overrides/isolates can disguise text direction in chat.
const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/g;

export interface ModeratedText {
  body: string;
  masked: boolean;
}

@Injectable()
export class ModerationService {
  private readonly blockedTerms: RegExp | null;

  constructor(config: ConfigService) {
    const terms = (config.get<string>('CHAT_BLOCKED_TERMS') ?? '')
      .split(',')
      .map((term) => term.trim())
      .filter((term) => term.length > 0)
      .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    this.blockedTerms =
      terms.length > 0 ? new RegExp(`(${terms.join('|')})`, 'giu') : null;
  }

  /** Normalizes chat text and masks configured blocked terms. */
  review(raw: unknown): ModeratedText {
    if (typeof raw !== 'string') {
      throw badRequest('MESSAGE_INVALID', 'Chat messages must be text.');
    }
    let body = raw
      .normalize('NFC')
      .replace(CONTROL_CHARACTERS, ' ')
      .replace(BIDI_CONTROLS, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (body.length === 0) {
      throw badRequest('MESSAGE_EMPTY', 'Chat messages cannot be empty.');
    }
    if ([...body].length > MAX_CHAT_LENGTH) {
      throw badRequest('MESSAGE_TOO_LONG', 'Chat message is too long.', {
        max: MAX_CHAT_LENGTH,
      });
    }
    let masked = false;
    if (this.blockedTerms) {
      body = body.replace(this.blockedTerms, (match) => {
        masked = true;
        return '*'.repeat([...match].length);
      });
    }
    return { body, masked };
  }
}
