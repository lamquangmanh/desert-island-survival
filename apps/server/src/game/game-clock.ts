import { Injectable } from '@nestjs/common';

@Injectable()
export class GameClock {
  now(): number {
    return Date.now();
  }
}
