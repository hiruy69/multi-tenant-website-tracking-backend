import {
  Injectable,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL = '7d';

export interface JwtPayload {
  sub: string;
  tenantId: string;
  role: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async signToken(payload: JwtPayload) {
    const accessSecret = this.config.getOrThrow<string>('ACCESS_TOKEN_SECRET');
    const refreshSecret = this.config.getOrThrow<string>(
      'REFRESH_TOKEN_SECRET',
    );

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: accessSecret,
      expiresIn: ACCESS_TOKEN_TTL,
    });

    const refreshToken = await this.jwtService.signAsync(
      { sub: payload.sub },
      {
        secret: refreshSecret,
        expiresIn: REFRESH_TOKEN_TTL,
      },
    );

    return {
      accessToken,
      refreshToken,
    };
  }
  async generateTokens(userId: string) {
    const tenantUser = await this.usersService.findTenantUser(userId);
    if (!tenantUser) {
      throw new ForbiddenException('User does not belong to this tenant');
    }

    const accessPayload: JwtPayload = {
      sub: userId,
      tenantId: tenantUser.tenantId,
      role: tenantUser.role,
    };

    return this.signToken(accessPayload);
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.generateTokens(user.id);
  }

  async refreshTokens(userId: string) {
    return this.generateTokens(userId);
  }
}
