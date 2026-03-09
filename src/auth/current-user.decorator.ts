import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface RequestUser {
  userId: string;
  tenantId: string;
  role: string;
}

export const CurrentUser = createParamDecorator(
  (
    key: keyof RequestUser,
    ctx: ExecutionContext,
  ): RequestUser | undefined | string => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as RequestUser | undefined;
    return key ? user?.[key] : user;
  },
);
