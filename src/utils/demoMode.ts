import type { User } from '@supabase/supabase-js'

export const DEFAULT_DEMO_ORGANIZATION_ID = '00000000-0000-0000-0000-0000000000d0'
export const DEFAULT_DEMO_ORGANIZATION_NAME = '종합병원 · 내과계 병동 [MAIN]'
export const DEFAULT_DEMO_SCHEDULE_KEY = 'sch_de0020260501'

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null
  }

  return value as Record<string, unknown>
}

export function isDemoUser(user: Pick<User, 'app_metadata'> | null | undefined): boolean {
  const appMeta = asRecord(user?.app_metadata)
  return appMeta?.is_demo === true
}

export function getDemoOrganizationIdFromUser(
  user: Pick<User, 'app_metadata'> | null | undefined,
): string | null {
  const appMeta = asRecord(user?.app_metadata)
  const rawOrgId = appMeta?.demo_organization_id
  return typeof rawOrgId === 'string' && rawOrgId.trim().length > 0 ? rawOrgId.trim() : null
}
