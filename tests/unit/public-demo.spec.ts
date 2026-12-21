 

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
  DEFAULT_DEMO_SCHEDULE_KEY,
  issueDemoSession,
  resetProvisionedDemoCache,
  type DemoAuthAnonClient,
  type DemoAuthServiceClient,
} from '@/../supabase/functions/demo-auth/service.ts'
import { requestDemoSession } from '@/api/demoAuth'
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
      defaultScheduleKey: DEFAULT_DEMO_SCHEDULE_KEY,
    })
    expect(updateMembershipEq).toHaveBeenCalledWith('id', 'm-1')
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
        .mockResolvedValueOnce(new Response('[]', { status: 200 }))
        .mockResolvedValueOnce(new Response('service unavailable', { status: 503 }))
      vi.stubGlobal('fetch', fetchMock)

      // 1. Happy path GET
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
      expect(JSON.parse(String(okRes.body))).toMatchObject({ ok: true })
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
      expect(JSON.parse(String(authRes.body))).toMatchObject({ ok: true })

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

  it('auto-enters the sample ward schedule on /demo mount and shows retry UI on error', async () => {
    startDemoSessionMock.mockResolvedValueOnce({
      success: true,
      organizationId: DEFAULT_DEMO_ORGANIZATION_ID,
      defaultScheduleKey: DEFAULT_DEMO_SCHEDULE_KEY,
    })

    const wrapper = mount(DemoEntryView)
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
})
