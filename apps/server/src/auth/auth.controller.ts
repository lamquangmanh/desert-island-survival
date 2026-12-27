import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { SESSION_COOKIE } from './auth.constants';
import { AuthService, hashToken } from './auth.service';
import { RealtimeService } from '../realtime/realtime.service';
import { CredentialsDto, RegisterDto } from './dto/credentials.dto';
import { SessionGuard } from './session.guard';
import { getSessionToken, type AuthenticatedRequest } from './auth.types';
import type { PublicAccount } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly realtime: RealtimeService,
  ) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(
    @Body() credentials: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ account: PublicAccount }> {
    const session = await this.authService.register(
      credentials.username,
      credentials.password,
      credentials.characterName,
    );
    this.setSessionCookie(response, session.token, session.expiresAt);
    return { account: session.account };
  }

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(
    @Body() credentials: CredentialsDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ account: PublicAccount }> {
    const session = await this.authService.login(
      credentials.username,
      credentials.password,
    );
    this.setSessionCookie(response, session.token, session.expiresAt);
    return { account: session.account };
  }

  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ ok: true }> {
    const token = getSessionToken(request);
    await this.authService.logout(token);
    if (token) this.realtime.disconnectSession(hashToken(token));
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
    return { ok: true };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  async me(
    @Req() request: AuthenticatedRequest,
  ): Promise<{ account: PublicAccount }> {
    return { account: await this.authService.getAccount(request.accountId) };
  }

  private setSessionCookie(
    response: Response,
    token: string,
    expiresAt: Date,
  ): void {
    response.cookie(SESSION_COOKIE, token, {
      ...this.cookieOptions(),
      expires: expiresAt,
    });
  }

  private cookieOptions(): {
    httpOnly: true;
    secure: boolean;
    sameSite: 'lax';
    path: string;
  } {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: process.env.SESSION_COOKIE_PATH || '/api',
    };
  }
}
