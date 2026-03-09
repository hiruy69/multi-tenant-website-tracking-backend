export const TenantRole = {
  ADMIN: 'tenant-admin',
  USER: 'tenant-user',
} as const;

export type TenantRole = (typeof TenantRole)[keyof typeof TenantRole];
