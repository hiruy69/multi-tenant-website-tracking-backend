import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantRolesGuard } from './tenant-roles.guard';

function mockExecutionContext(
  user?: Record<string, unknown>,
): ExecutionContext {
  return {
    getHandler: jest.fn(),
    getClass: jest.fn(),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
      getResponse: jest.fn(),
      getNext: jest.fn(),
    }),
  } as unknown as ExecutionContext;
}

describe('TenantRolesGuard', () => {
  let guard: TenantRolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new TenantRolesGuard(reflector);
  });

  it('allows access when no @TenantRoles metadata is set', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

    const ctx = mockExecutionContext({ role: 'tenant-user' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows access when user role matches an allowed role', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue(['tenant-admin', 'tenant-user']);

    const ctx = mockExecutionContext({ role: 'tenant-user' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws ForbiddenException when user role does not match', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue(['tenant-admin']);

    const ctx = mockExecutionContext({ role: 'tenant-user' });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when no user on request', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue(['tenant-admin']);

    const ctx = mockExecutionContext(undefined);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
