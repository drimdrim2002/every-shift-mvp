 

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHead } from '@unhead/vue/client'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import proxySolverApi from '../../api/solver-proxy.js'
import {
  DEFAULT_DEMO_ORGANIZATION_ID,
  DEFAULT_DEMO_ORGANIZATION_NAME,
  DEFAULT_DEMO_SCHEDULE_KEY,
  issueDemoSession,
  resetProvisionedDemoCache,
  type DemoAuthAnonClient,
  type DemoAuthServiceClient,
} from '@/../supabase/functions/demo-auth/service.ts'
import { requestDemoSession } from '@/api/demoAuth'
import DemoHeadNurseChecklist from '@/components/demo/DemoHeadNurseChecklist.vue'
import DemoReadOnlyModal from '@/components/demo/DemoReadOnlyModal.vue'
import DemoTopBanner from '@/components/demo/DemoTopBanner.vue'
import { useDemoGuard } from '@/composables/useDemoGuard'
import { getDemoCtaUrl } from '@/config/publicInquiry'
import {
  LOGIN_ROUTE_PATH,
  PUBLIC_DEMO_ROUTE_PATH,
  PUBLIC_ROOT_ROUTE_PATH,
  SIGNUP_ROUTE_PATH,
  getScheduleStep5RoutePath,
} from '@/constants/routes'
import { resolveAuthNavigationTarget } from '@/router/guards'
import { createAppRoutes } from '@/router/index'
import { useDemoModalStore } from '@/stores/demoModal'
import { useRbacStore } from '@/stores/rbac'
import {
  buildDemoPreceptorPairProofs,
  buildDemoUnfulfilledOffItems,
  findEmployeeCalendarPage,
} from '@/utils/demoOnboarding'
import {
  prewarmDemoEdgeFunctions,
  resetDemoPrefetchStateForTests,
} from '@/utils/demoPrefetch'
import type { Employee } from '@/types/employee'
import DemoEntryView from '@/views/DemoEntryView.vue'
import PublicLandingView from '@/views/PublicLandingView.vue'

const { pushMock, replaceMock, startDemoSessionMock, clearDemoSessionMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  startDemoSessionMock: vi.fn(),
  clearDemoSessionMock: vi.fn(),
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRouter: () => ({
      push: pushMock,
      replace: replaceMock,
    }),
    useRoute: () => ({
      path: getScheduleStep5RoutePath(DEFAULT_DEMO_SCHEDULE_KEY),
      query: {},
    }),
  }
})

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    isDemo: true,
    loading: false,
    startDemoSession: startDemoSessionMock,
    clearDemoSession: clearDemoSessionMock,
  }),
}))

function createMockRes() {
  const headers: Record<string, string> = {}
  return {
    statusCode: 200,
    headers,
    body: null as unknown,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value
    },
    send(payload: unknown) {
      this.body = payload
    },
  }
}

describe('public no-login sample ward demo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetProvisionedDemoCache()
    resetDemoPrefetchStateForTests()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('prioritizes VITE_DEMO_CTA_URL and falls back to VITE_PUBLIC_INQUIRY_FORM_URL', () => {
    expect(
      getDemoCtaUrl({
        VITE_DEMO_CTA_URL: 'https://open.kakao.com/o/everyshift-demo',
        VITE_PUBLIC_INQUIRY_FORM_URL: 'https://forms.gle/inquiry',
      }),
    ).toBe('https://open.kakao.com/o/everyshift-demo')

    expect(
      getDemoCtaUrl({
        VITE_DEMO_CTA_URL: '   ',
        VITE_PUBLIC_INQUIRY_FORM_URL: 'https://forms.gle/inquiry',
      }),
    ).toBe('https://forms.gle/inquiry')
  })

  it('mints a read-only demo session and locks membership role to user in demo-auth service', async () => {
    const updateMembershipEq = vi.fn().mockResolvedValue({ error: null })
    const serviceClient: DemoAuthServiceClient = {
      auth: {
        admin: {
          generateLink: vi.fn().mockResolvedValue({
            data: {
              properties: { hashed_token: 'hashed-otp-123' },
              user: {
                id: 'demo-user-uuid',
                email: 'demo@everyshift.co.kr',
                app_metadata: {
                  is_demo: true,
                  demo_organization_id: DEFAULT_DEMO_ORGANIZATION_ID,
                },
              },
            },
            error: null,
          }),
          createUser: vi.fn(),
          updateUserById: vi.fn(),
        },
      },
      from: vi.fn((table: string) => {
        if (table === 'profiles') {
          return {
            upsert: vi.fn().mockResolvedValue({ error: null }),
            select: vi.fn(),
            insert: vi.fn(),
            update: vi.fn(),
          } as unknown as ReturnType<DemoAuthServiceClient['from']>
        }

        return {
          upsert: vi.fn(),
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              eq: vi.fn(() => ({
                limit: vi.fn(() => ({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { id: 'm-1', role: 'admin', status: 'approved' },
                    error: null,
                  }),
                })),
              })),
            })),
          })),
          insert: vi.fn(),
          update: vi.fn(() => ({
            eq: updateMembershipEq,
          })),
        } as unknown as ReturnType<DemoAuthServiceClient['from']>
      }),
    }

    const anonClient: DemoAuthAnonClient = {
      auth: {
        verifyOtp: vi.fn().mockResolvedValue({
          data: {
            session: {
              access_token: 'demo-access-jwt',
              refresh_token: 'demo-refresh-jwt',
              expires_in: 3600,
            },
          },
          error: null,
        }),
      },
    }

    const session = await issueDemoSession(serviceClient, anonClient)
    expect(session).toEqual({
      accessToken: 'demo-access-jwt',
      refreshToken: 'demo-refresh-jwt',
      expiresIn: 3600,
      organizationId: DEFAULT_DEMO_ORGANIZATION_ID,
      organizationName: DEFAULT_DEMO_ORGANIZATION_NAME,
      defaultScheduleKey: DEFAULT_DEMO_SCHEDULE_KEY,
    })
    expect(updateMembershipEq).toHaveBeenCalledWith('id', 'm-1')

    // Second warm call skips DB provisioning queries via in-memory cache
    const fromCallCountAfterFirst = (serviceClient.from as ReturnType<typeof vi.fn>).mock.calls.length
    const warmSession = await issueDemoSession(serviceClient, anonClient)
    expect(warmSession.accessToken).toBe('demo-access-jwt')
    expect((serviceClient.from as ReturnType<typeof vi.fn>).mock.calls.length).toBe(
      fromCallCountAfterFirst,
    )
  })

  it('forwards POST /api/auth/demo and blocks solver execution for demo tokens in solver-proxy', async () => {
    process.env.SUPABASE_URL = 'https://example.supabase.co'
    process.env.SUPABASE_ANON_KEY = 'anon-key'

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: 'a', refreshToken: 'r' },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'demo-user-id',
            app_metadata: { is_demo: true },
          }),
          { status: 200 },
        ),
      )

    vi.stubGlobal('fetch', fetchMock)

    const demoAuthRes = createMockRes()
    await proxySolverApi(
      {
        method: 'POST',
        url: '/api/auth/demo',
        query: { path: ['auth', 'demo'] },
        headers: {},
      },
      demoAuthRes,
    )
    expect(demoAuthRes.statusCode).toBe(200)
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://example.supabase.co/functions/v1/demo-auth',
      expect.objectContaining({ method: 'POST' }),
    )

    const solverRes = createMockRes()
    await proxySolverApi(
      {
        method: 'POST',
        url: '/api/solve',
        query: { path: ['solve'] },
        headers: { authorization: 'Bearer demo-jwt' },
      },
      solverRes,
    )
    expect(solverRes.statusCode).toBe(403)
    expect(JSON.parse(String(solverRes.body))).toMatchObject({
      code: 'demo_read_only',
    })
  })

  it('handles GET /api/keepalive with method, CRON_SECRET, and upstream status checks', async () => {
    process.env.SUPABASE_URL = 'https://example.supabase.co'
    process.env.SUPABASE_ANON_KEY = 'anon-key'
    const previousCronSecret = process.env.CRON_SECRET

    try {
      delete process.env.CRON_SECRET
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('[]', { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, warm: true }), { status: 200 }))
        .mockResolvedValueOnce(new Response('[]', { status: 200 }))
        .mockResolvedValueOnce(new Response('warm error', { status: 503 }))
        .mockResolvedValueOnce(new Response('service unavailable', { status: 503 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, warm: true }), { status: 200 }))
      vi.stubGlobal('fetch', fetchMock)

      // 1. Happy path GET (DB keepalive + best-effort demo-auth warm)
      const okRes = createMockRes()
      await proxySolverApi(
        {
          method: 'GET',
          url: '/api/keepalive',
          query: { path: ['keepalive'] },
          headers: {},
        },
        okRes,
      )
      expect(okRes.statusCode).toBe(200)
      expect(JSON.parse(String(okRes.body))).toMatchObject({ ok: true, demoAuthWarmed: true })
      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        'https://example.supabase.co/rest/v1/organizations?select=id&limit=1',
        {
          method: 'GET',
          headers: {
            apikey: 'anon-key',
            Authorization: 'Bearer anon-key',
          },
        },
      )
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        'https://example.supabase.co/functions/v1/demo-auth',
        {
          method: 'GET',
          headers: {
            apikey: 'anon-key',
          },
        },
      )

      // 2. Method guard
      const postRes = createMockRes()
      await proxySolverApi(
        {
          method: 'POST',
          url: '/api/keepalive',
          query: { path: ['keepalive'] },
          headers: {},
        },
        postRes,
      )
      expect(postRes.statusCode).toBe(405)

      // 3. CRON_SECRET enforcement
      process.env.CRON_SECRET = 'secret-token'
      const unauthRes = createMockRes()
      await proxySolverApi(
        {
          method: 'GET',
          url: '/api/keepalive',
          query: { path: ['keepalive'] },
          headers: {},
        },
        unauthRes,
      )
      expect(unauthRes.statusCode).toBe(401)

      const authRes = createMockRes()
      await proxySolverApi(
        {
          method: 'GET',
          url: '/api/keepalive',
          query: { path: ['keepalive'] },
          headers: { authorization: 'Bearer secret-token' },
        },
        authRes,
      )
      expect(authRes.statusCode).toBe(200)
      expect(JSON.parse(String(authRes.body))).toMatchObject({ ok: true, demoAuthWarmed: false })

      // 4. Upstream 503 -> 502
      delete process.env.CRON_SECRET
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      const failRes = createMockRes()
      await proxySolverApi(
        {
          method: 'GET',
          url: '/api/keepalive',
          query: { path: ['keepalive'] },
          headers: {},
        },
        failRes,
      )
      expect(failRes.statusCode).toBe(502)
      expect(JSON.parse(String(failRes.body))).toMatchObject({
        ok: false,
        code: 'supabase_keepalive_failed',
        upstreamStatus: 503,
      })
      errorSpy.mockRestore()
    } finally {
      if (previousCronSecret === undefined) {
        delete process.env.CRON_SECRET
      } else {
        process.env.CRON_SECRET = previousCronSecret
      }
    }
  })

  it('calls demo-auth Edge Function and parses tokens in requestDemoSession', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: 'jwt-access',
            refreshToken: 'jwt-refresh',
            expiresIn: 3600,
            organizationId: DEFAULT_DEMO_ORGANIZATION_ID,
            defaultScheduleKey: DEFAULT_DEMO_SCHEDULE_KEY,
          },
        }),
        { status: 200 },
      ),
    )

    const result = await requestDemoSession(fetcher, {
      VITE_SUPABASE_URL: 'https://demo.supabase.co/',
      VITE_SUPABASE_ANON_KEY: 'anon-123',
    })

    expect(fetcher).toHaveBeenCalledWith(
      'https://demo.supabase.co/functions/v1/demo-auth',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ apikey: 'anon-123' }),
      }),
    )
    expect(result.defaultScheduleKey).toBe(DEFAULT_DEMO_SCHEDULE_KEY)
    expect(result.organizationName).toBe(DEFAULT_DEMO_ORGANIZATION_NAME)
  })

  it('hydrates demo RBAC context without extra DB calls and prewarms Edge Functions safely', async () => {
    const rbacStore = useRbacStore()
    rbacStore.hydrateDemoAccessContext(
      {
        id: 'demo-user-1',
        app_metadata: {
          is_demo: true,
          demo_organization_id: DEFAULT_DEMO_ORGANIZATION_ID,
        },
        user_metadata: {},
        aud: 'authenticated',
        created_at: '',
      },
      DEFAULT_DEMO_ORGANIZATION_ID,
      DEFAULT_DEMO_ORGANIZATION_NAME,
    )

    expect(rbacStore.isDemo).toBe(true)
    expect(rbacStore.accessState).toBe('user_active')
    expect(rbacStore.selectedOrganizationId).toBe(DEFAULT_DEMO_ORGANIZATION_ID)
    expect(rbacStore.abilities.canManageSchedules).toBe(true)
    expect(rbacStore.organizationOptions).toEqual([
      {
        id: DEFAULT_DEMO_ORGANIZATION_ID,
        name: DEFAULT_DEMO_ORGANIZATION_NAME,
        membershipRole: 'user',
      },
    ])

    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    prewarmDemoEdgeFunctions({
      includePhase2Schedule: false,
      env: {
        VITE_SUPABASE_URL: 'https://demo.supabase.co/',
        VITE_SUPABASE_ANON_KEY: 'anon-123',
      },
      fetcher,
    })
    prewarmDemoEdgeFunctions({
      includePhase2Schedule: true,
      env: {
        VITE_SUPABASE_URL: 'https://demo.supabase.co/',
        VITE_SUPABASE_ANON_KEY: 'anon-123',
      },
      fetcher,
    })

    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      'https://demo.supabase.co/functions/v1/demo-auth',
      expect.objectContaining({ method: 'GET' }),
    )
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      `https://demo.supabase.co/functions/v1/phase2-schedule/schedules/${DEFAULT_DEMO_SCHEDULE_KEY}/compare`,
      expect.objectContaining({ method: 'OPTIONS' }),
    )
  })

  it('registers /demo and catch-all routes and lets demo sessions visit /login, /signup, and / without bounce', () => {
    const routes = createAppRoutes(false)
    const demoRoute = routes.find((route) => route.path === PUBLIC_DEMO_ROUTE_PATH)
    const notFoundRoute = routes.find((route) => route.path === '/:pathMatch(.*)*')

    expect(demoRoute?.meta).toMatchObject({ requiresAuth: false })
    expect(notFoundRoute?.redirect).toBe(PUBLIC_ROOT_ROUTE_PATH)

    expect(
      resolveAuthNavigationTarget({
        toPath: LOGIN_ROUTE_PATH,
        isAuthenticated: true,
        accessState: 'user_active',
        isDemo: true,
      }),
    ).toBeNull()

    expect(
      resolveAuthNavigationTarget({
        toPath: SIGNUP_ROUTE_PATH,
        isAuthenticated: true,
        accessState: 'user_active',
        isDemo: true,
      }),
    ).toBeNull()

    expect(
      resolveAuthNavigationTarget({
        toPath: PUBLIC_ROOT_ROUTE_PATH,
        isAuthenticated: true,
        accessState: 'user_active',
        isDemo: true,
      }),
    ).toBeNull()
  })

  it('renders Primary demo CTA on PublicLandingView linking to /demo', () => {
    const wrapper = mount(PublicLandingView, {
      global: {
        plugins: [createHead()],
        stubs: {
          RouterLink: RouterLinkStub,
        },
      },
    })

    const heroDemoCta = wrapper.getComponent('[data-test="public-hero-demo"]')
    expect(heroDemoCta.text()).toBe('로그인 없이 샘플 병동 바로 보기')
    expect(heroDemoCta.props('to')).toBe(PUBLIC_DEMO_ROUTE_PATH)
    wrapper.unmount()
  })

  it('auto-enters the sample ward schedule on /demo mount, shows Before summary, and shows retry UI on error', async () => {
    let resolveStart: ((value: unknown) => void) | null = null
    startDemoSessionMock.mockImplementationOnce(
      () =>
        new Promise((resolvePromise) => {
          resolveStart = resolvePromise
        }),
    )

    const wrapper = mount(DemoEntryView)
    expect(wrapper.get('[data-test="demo-entry-ward-summary"]').text()).toContain('간호사 19명')
    expect(wrapper.get('[data-test="demo-entry-ward-summary"]').text()).toContain('프리셉터 4쌍')
    expect(wrapper.get('[data-test="demo-entry-ward-summary"]').text()).toContain('오프 요청 50건')
    expect(wrapper.get('[data-test="demo-entry-ward-summary"]').text()).toContain('복지부 가이드라인')
    expect(wrapper.get('[data-test="demo-entry-progress"]').text()).toContain('샘플 세션 준비')

    resolveStart?.({
      success: true,
      organizationId: DEFAULT_DEMO_ORGANIZATION_ID,
      defaultScheduleKey: DEFAULT_DEMO_SCHEDULE_KEY,
    })
    await flushPromises()

    expect(startDemoSessionMock).toHaveBeenCalledTimes(1)
    expect(replaceMock).toHaveBeenCalledWith(getScheduleStep5RoutePath(DEFAULT_DEMO_SCHEDULE_KEY))
    wrapper.unmount()

    startDemoSessionMock.mockResolvedValueOnce({
      success: false,
      error: '네트워크 오류',
    })

    const errorWrapper = mount(DemoEntryView)
    await flushPromises()

    expect(errorWrapper.get('[data-test="demo-entry-error"]').text()).toContain('네트워크 오류')
    errorWrapper.unmount()
  })

  it('renders DemoTopBanner quick navigation and clears demo session on exit', async () => {
    vi.stubEnv('VITE_DEMO_CTA_URL', 'https://open.kakao.com/o/everyshift')

    const wrapper = mount(DemoTopBanner, {
      global: {
        stubs: {
          RouterLink: RouterLinkStub,
        },
      },
    })

    expect(wrapper.get('[data-test="demo-top-banner-copy"]').text()).toContain(
      '실제 병동 규칙을 반영한 샘플 화면입니다 (읽기 전용)',
    )
    expect(wrapper.get('[data-test="demo-banner-cta"]').attributes('href')).toBe(
      'https://open.kakao.com/o/everyshift',
    )

    await wrapper.get('[data-test="demo-banner-exit"]').trigger('click')
    expect(clearDemoSessionMock).toHaveBeenCalledTimes(1)
    expect(pushMock).toHaveBeenCalledWith(PUBLIC_ROOT_ROUTE_PATH)
    wrapper.unmount()
  })

  it('intercepts write actions via useDemoGuard and opens DemoReadOnlyModal', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const rbacStore = useRbacStore()
    rbacStore.setSessionUser({
      id: 'demo-user',
      app_metadata: { is_demo: true },
      user_metadata: {},
      aud: 'authenticated',
      created_at: '',
    })

    const GuardProbe = defineComponent({
      setup() {
        const { guardDemoWrite, notifyDemoExcelDownloaded } = useDemoGuard()
        return () =>
          h('div', [
            h(
              'button',
              { 'data-test': 'probe-write', onClick: () => guardDemoWrite('근무칸 수정') },
              '수정',
            ),
            h(
              'button',
              { 'data-test': 'probe-excel', onClick: () => notifyDemoExcelDownloaded() },
              '엑셀',
            ),
          ])
      },
    })

    const demoModalStore = useDemoModalStore()
    const probeWrapper = mount(GuardProbe, { global: { plugins: [pinia] } })

    probeWrapper.get('[data-test="probe-write"]').trigger('click')
    expect(demoModalStore.isOpen).toBe(true)
    expect(demoModalStore.reason).toBe('read_only')

    const modalWrapper = mount(DemoReadOnlyModal, {
      attachTo: document.body,
      global: {
        plugins: [pinia],
        stubs: {
          RouterLink: RouterLinkStub,
          Teleport: true,
        },
      },
    })

    expect(document.body.textContent ?? modalWrapper.text()).toContain('읽기 전용 샘플 화면')
    expect(document.body.textContent ?? modalWrapper.text()).toContain(
      '무료 초안 세팅 / 피드백 신청하기',
    )

    await probeWrapper.get('[data-test="probe-excel"]').trigger('click')
    expect(demoModalStore.reason).toBe('excel_downloaded')
    expect(document.body.textContent ?? modalWrapper.text()).toContain(
      '샘플 근무표 엑셀 다운로드 완료',
    )

    modalWrapper.unmount()
    probeWrapper.unmount()
  })

  it('defines mobile (<768px) sticky-right release in ScheduleGrid so date columns remain visible', () => {
    const source = readFileSync(
      resolve(__dirname, '../../src/components/schedule/ScheduleGrid.vue'),
      'utf8',
    )

    expect(source).toContain('@media (max-width: 767px)')
    expect(source).toContain('--employee-col-width: 96px;')
    expect(source).toContain('position: static;')
  })

  it('computes demo onboarding proofs and handles DemoHeadNurseChecklist interactions', async () => {
    const employees: Employee[] = [
      {
        id: 'p-1',
        organizationId: DEFAULT_DEMO_ORGANIZATION_ID,
        employeeId: 'N04',
        name: '정다래Q',
        availableShifts: ['D', 'E', 'N', 'O'],
        preceptorId: null,
      },
      {
        id: 't-1',
        organizationId: DEFAULT_DEMO_ORGANIZATION_ID,
        employeeId: 'N07',
        name: '이민지',
        availableShifts: ['D', 'E', 'N', 'O'],
        preceptorId: 'p-1',
      },
      {
        id: 'p-2',
        organizationId: DEFAULT_DEMO_ORGANIZATION_ID,
        employeeId: 'N17',
        name: '정유나Q',
        availableShifts: ['D', 'E', 'N', 'O'],
        preceptorId: null,
      },
    ]

    const assignments = {
      'p-1': { '2026-05-01': 'D', '2026-05-02': 'E' },
      't-1': { '2026-05-01': 'D', '2026-05-02': 'E' },
      'p-2': { '2026-05-07': 'E' },
    }

    const pairs = buildDemoPreceptorPairProofs(employees, assignments, '2026-05')
    expect(pairs).toHaveLength(1)
    expect(pairs[0]).toMatchObject({
      preceptorName: '정다래Q',
      precepteeName: '이민지',
      matchedDays: 2,
      totalDays: 2,
      isFullMatch: true,
    })

    const unfulfilled = buildDemoUnfulfilledOffItems({
      employees,
      assignments,
      offRequests: { 'p-2': { '2026-05-07': 'O' } },
      offRequestNotes: {},
      offRequestResults: [
        {
          employeeId: 'p-2',
          date: '2026-05-07',
          requestNote: null,
          fulfilled: false,
          reason: '요청된 Off가 배정되지 않았습니다.',
        },
      ],
    })
    expect(unfulfilled).toEqual([
      {
        employeeId: 'p-2',
        employeeCode: 'N17',
        employeeName: '정유나Q',
        date: '2026-05-07',
        actualAssignment: 'E',
        reason: '요청된 Off가 배정되지 않았습니다.',
      },
    ])

    expect(findEmployeeCalendarPage(employees, 'p-2', 2)).toBe(2)

    const wrapper = mount(DemoHeadNurseChecklist, {
      props: {
        preceptorPairs: pairs,
        unfulfilledOffItems: unfulfilled,
        totalOffRequests: 50,
        fulfilledOffRequests: 46,
        offReflectionRate: 92,
      },
    })

    await wrapper.get('[data-test="demo-question-preceptor"]').trigger('click')
    expect(wrapper.emitted('inspect-preceptor-pairs')?.[0]).toEqual([])
    expect(wrapper.get('[data-test="demo-checklist-answer"]').text()).toContain('1쌍 100% 동반 배정')

    await wrapper.get('[data-test="demo-pair-pill"]').trigger('click')
    expect(wrapper.emitted('inspect-preceptor-pairs')?.[1]).toEqual([
      { employeeIds: ['p-1', 't-1'], focusEmployeeId: 'p-1' },
    ])

    await wrapper.get('[data-test="demo-question-off-requests"]').trigger('click')
    expect(wrapper.get('[data-test="demo-checklist-answer"]').text()).toContain(
      '최소 인력·연속 근무 가이드라인 준수를 위해 자동 조정',
    )
    expect(wrapper.get('[data-test="demo-unfulfilled-off-item"]').text()).toContain('5/7 정유나Q(N17) → E 배정')
    await wrapper.get('[data-test="demo-open-off-request-modal"]').trigger('click')
    expect(wrapper.emitted('open-off-request-modal')).toHaveLength(1)

    await wrapper.get('[data-test="demo-question-fairness"]').trigger('click')
    expect(wrapper.emitted('navigate-fairness')).toHaveLength(1)

    await wrapper.get('[data-test="demo-checklist-close"]').trigger('click')
    expect(wrapper.find('[data-test="demo-head-nurse-checklist"]').exists()).toBe(false)
    await wrapper.get('[data-test="demo-checklist-reopen"]').trigger('click')
    expect(wrapper.find('[data-test="demo-head-nurse-checklist"]').exists()).toBe(true)

    wrapper.unmount()
  })
})
