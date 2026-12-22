import { DEFAULT_DEMO_SCHEDULE_KEY } from '@/utils/demoMode'

export interface DemoPrefetchEnv {
  VITE_SUPABASE_URL?: string
  VITE_SUPABASE_ANON_KEY?: string
}

export interface PrewarmDemoEdgeFunctionsOptions {
  includePhase2Schedule?: boolean
  env?: DemoPrefetchEnv
  fetcher?: typeof fetch
}

let hasPrefetchedCoreChunks = false
let hasPrefetchedWorkPerformanceChunk = false
let hasPrewarmedDemoAuth = false
let hasPrewarmedPhase2Schedule = false

export function resetDemoPrefetchStateForTests(): void {
  hasPrefetchedCoreChunks = false
  hasPrefetchedWorkPerformanceChunk = false
  hasPrewarmedDemoAuth = false
  hasPrewarmedPhase2Schedule = false
}

export function prefetchDemoRouteChunks(): void {
  if (hasPrefetchedCoreChunks) {
    return
  }

  hasPrefetchedCoreChunks = true
  void Promise.allSettled([
    import('@/components/layout/DefaultLayout.vue'),
    import('@/views/schedule/Step5Result.vue'),
  ])
}

export function prefetchDemoWorkPerformanceChunk(): void {
  if (hasPrefetchedWorkPerformanceChunk) {
    return
  }

  hasPrefetchedWorkPerformanceChunk = true
  void import('@/views/schedule/WorkPerformance.vue').catch(() => {
    hasPrefetchedWorkPerformanceChunk = false
  })
}

export function prewarmDemoEdgeFunctions(options: PrewarmDemoEdgeFunctionsOptions = {}): void {
  const env = options.env ?? import.meta.env
  const fetcher = options.fetcher ?? (typeof fetch === 'function' ? fetch : null)
  const supabaseUrl = (env.VITE_SUPABASE_URL ?? '').trim().replace(/\/$/, '')
  const anonKey = (env.VITE_SUPABASE_ANON_KEY ?? '').trim()

  if (!fetcher || !supabaseUrl || !anonKey) {
    return
  }

  if (!hasPrewarmedDemoAuth && !options.includePhase2Schedule) {
    hasPrewarmedDemoAuth = true
    void fetcher(`${supabaseUrl}/functions/v1/demo-auth`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
      },
      mode: 'cors',
      credentials: 'omit',
    }).catch(() => {
      hasPrewarmedDemoAuth = false
    })
  }

  if (options.includePhase2Schedule && !hasPrewarmedPhase2Schedule) {
    hasPrewarmedPhase2Schedule = true
    void fetcher(
      `${supabaseUrl}/functions/v1/phase2-schedule/schedules/${DEFAULT_DEMO_SCHEDULE_KEY}/compare`,
      {
        method: 'OPTIONS',
        mode: 'cors',
        credentials: 'omit',
      },
    ).catch(() => {
      hasPrewarmedPhase2Schedule = false
    })
  }
}
