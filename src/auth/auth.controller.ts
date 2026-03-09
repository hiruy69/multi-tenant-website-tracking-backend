import { Body, Controller, Post, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { JwtRefreshGuard } from './jwt-refresh.guard';
import { CurrentUser } from './current-user.decorator';

const REFRESH_COOKIE = 'refresh_token';
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: REFRESH_TTL_MS,
    path: '/',
  });
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @Post('login')
  @ApiOperation({
    summary: 'Login with email and password',
    description:
      'Returns an access token in the response body and sets a refresh_token HttpOnly cookie.',
  })
  @ApiBody({
    type: LoginDto,
    examples: {
      acmeAdmin: {
        summary: 'Acme tenant admin',
        value: { email: 'admin@acme.com', password: 'Password123!' },
      },
      acmeUser: {
        summary: 'Acme tenant user',
        value: { email: 'user@acme.com', password: 'Password123!' },
      },
      betaAdmin: {
        summary: 'Beta tenant admin',
        value: { email: 'admin@beta.com', password: 'Password123!' },
      },
    },
  })
  @ApiResponse({
    status: 201,
    content: {
      'application/json': {
        example: {
          statusCode: 201,
          data: {
            accessToken: 'eyJhbGciOiJIUzI1N....',
          },
          error: null,
        },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'Invalid email or password' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, refreshToken } = await this.authService.login(
      dto.email,
      dto.password,
    );
    setRefreshCookie(res, refreshToken);
    return { accessToken };
  }

  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('refresh')
  @UseGuards(JwtRefreshGuard)
  async refresh(
    @CurrentUser('userId') userId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, refreshToken } =
      await this.authService.refreshTokens(userId);
    setRefreshCookie(res, refreshToken);
    return { accessToken };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(REFRESH_COOKIE, { path: '/' });
    return { message: 'Logged out' };
  }
}
