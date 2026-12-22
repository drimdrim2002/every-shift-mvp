import {
  DEFAULT_DEMO_ORGANIZATION_ID,
  DEFAULT_DEMO_ORGANIZATION_NAME,
  DEFAULT_DEMO_SCHEDULE_KEY,
} from '@/utils/demoMode'

export interface DemoSessionResponseData {
  accessToken: string
  refreshToken: string
  expiresIn: number | null
  organizationId: string
  organizationName: string
  defaultScheduleKey: string
}

interface DemoAuthApiEnvelope {
  success?: boolean
  data?: Partial<DemoSessionResponseData>
  error?: {
    code?: string
    message?: string
  }
}

export interface DemoAuthRuntimeEnv {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_ANON_KEY?: string
}

function resolveDemoAuthEndpoint(env: DemoAuthRuntimeEnv): {
  url: string
  headers: Record<string, string>
} {
  const supabaseUrl = (env.VITE_SUPABASE_URL ?? '').trim().replace(/\/$/, '')
  const anonKey = (env.VITE_SUPABASE_ANON_KEY ?? '').trim()

  if (supabaseUrl && anonKey) {
    return {
      url: `${supabaseUrl}/functions/v1/demo-auth`,
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
    }
  }

  return {
    url: '/api/auth/demo',
    headers: {
      'Content-Type': 'application/json',
    },
  }
}

export async function requestDemoSession(
  fetcher: typeof fetch = fetch,
  env: DemoAuthRuntimeEnv = import.meta.env,
): Promise<DemoSessionResponseData> {
  const { url, headers } = resolveDemoAuthEndpoint(env)
  const response = await fetcher(url, {
    method: 'POST',
    headers,
    mode: 'cors',
    credentials: 'omit',
  })

  let payload: DemoAuthApiEnvelope | null = null
  try {
    payload = (await response.json()) as DemoAuthApiEnvelope
  } catch {
    payload = null
  }

  if (!response.ok || !payload?.success || !payload.data) {
    const errorMessage =
      payload?.error?.message?.trim() || '샘플 병동 데모 세션을 불러오지 못했습니다.'
    throw new Error(errorMessage)
  }

  const accessToken = (payload.data.accessToken ?? '').trim()
  const refreshToken = (payload.data.refreshToken ?? '').trim()

  if (!accessToken || !refreshToken) {
    throw new Error('유효한 데모 인증 토큰을 받지 못했습니다.')
  }

  return {
    accessToken,
    refreshToken,
    expiresIn: typeof payload.data.expiresIn === 'number' ? payload.data.expiresIn : null,
    organizationId: (payload.data.organizationId ?? '').trim() || DEFAULT_DEMO_ORGANIZATION_ID,
    organizationName:
      (payload.data.organizationName ?? '').trim() || DEFAULT_DEMO_ORGANIZATION_NAME,
    defaultScheduleKey:
      (payload.data.defaultScheduleKey ?? '').trim() || DEFAULT_DEMO_SCHEDULE_KEY,
  }
}
