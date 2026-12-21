<template>
  <div
    data-test="demo-top-banner"
    role="region"
    aria-label="샘플 병동 데모 안내"
    class="z-30 shrink-0 border-b border-emerald-800 bg-emerald-950 px-3 py-2 text-white sm:px-6"
  >
    <div class="mx-auto flex w-full max-w-[1440px] flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
      <div class="flex flex-wrap items-center justify-between gap-2 lg:justify-start">
        <p
          data-test="demo-top-banner-copy"
          class="break-keep text-xs font-semibold leading-5 text-emerald-50 sm:text-sm"
        >
          👀 실제 병동 규칙을 반영한 샘플 화면입니다 (읽기 전용)
        </p>

        <nav
          aria-label="샘플 화면 빠른 이동"
          class="flex flex-wrap items-center gap-1"
        >
          <RouterLink
            data-test="demo-quick-nav-schedule"
            :to="scheduleResultQuickPath"
            class="rounded px-2 py-0.5 text-[11px] font-medium transition sm:text-xs"
            :class="
              isScheduleResultActive
                ? 'bg-emerald-700 text-white'
                : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-800'
            "
          >
            AI 근무표
          </RouterLink>
          <RouterLink
            data-test="demo-quick-nav-fairness"
            :to="fairnessQuickPath"
            class="rounded px-2 py-0.5 text-[11px] font-medium transition sm:text-xs"
            :class="
              isFairnessActive
                ? 'bg-emerald-700 text-white'
                : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-800'
            "
          >
            누적 공정성
          </RouterLink>
          <RouterLink
            data-test="demo-quick-nav-rules"
            :to="rulesQuickLocation"
            class="rounded px-2 py-0.5 text-[11px] font-medium transition sm:text-xs"
            :class="
              isRulesActive
                ? 'bg-emerald-700 text-white'
                : 'bg-emerald-900/70 text-emerald-100 hover:bg-emerald-800'
            "
          >
            병동 규칙
          </RouterLink>
        </nav>
      </div>

      <div class="flex items-center justify-end gap-2">
        <a
          v-if="demoCtaUrl"
          data-test="demo-banner-cta"
          :href="demoCtaUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex min-h-8 flex-1 items-center justify-center rounded-md bg-amber-400 px-3 py-1 text-center text-xs font-bold text-slate-950 transition hover:bg-amber-300 sm:flex-none"
        >
          우리 병동 익명 엑셀로 무료 초안 받기
        </a>
        <RouterLink
          v-else
          data-test="demo-banner-cta"
          :to="fallbackSignupLocation"
          class="inline-flex min-h-8 flex-1 items-center justify-center rounded-md bg-amber-400 px-3 py-1 text-center text-xs font-bold text-slate-950 transition hover:bg-amber-300 sm:flex-none"
        >
          우리 병동 익명 엑셀로 무료 초안 받기
        </RouterLink>

        <button
          data-test="demo-banner-exit"
          type="button"
          class="inline-flex min-h-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-emerald-700 bg-transparent px-2.5 py-1 text-xs font-medium text-emerald-100 transition hover:bg-emerald-900 hover:text-white"
          @click="handleExitDemo"
        >
          데모 나가기
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { getDemoCtaUrl } from '@/config/publicInquiry'
import {
  PUBLIC_ROOT_ROUTE_PATH,
  SIGNUP_ROUTE_PATH,
  getScheduleResultsRoutePath,
  getScheduleStep5RoutePath,
  getScheduleStepRoutePath,
  getWorkPerformanceRoutePath,
  isOpsRoutePath,
  isScheduleStep5RoutePath,
} from '@/constants/routes'
import { useAuthStore } from '@/stores/auth'
import { DEFAULT_DEMO_SCHEDULE_KEY } from '@/utils/demoMode'
import { isSetupEntryMode } from '@/utils/scheduleEntryMode'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const demoCtaUrl = getDemoCtaUrl()
const scheduleResultQuickPath = getScheduleStep5RoutePath(DEFAULT_DEMO_SCHEDULE_KEY)
const fairnessQuickPath = getWorkPerformanceRoutePath()
const rulesQuickLocation: RouteLocationRaw = {
  path: getScheduleStepRoutePath(2),
  query: { context: 'setup' },
}
const fallbackSignupLocation: RouteLocationRaw = {
  path: SIGNUP_ROUTE_PATH,
  query: { role: 'admin' },
}

const isScheduleResultActive = computed(
  () =>
    isScheduleStep5RoutePath(route.path) || route.path === getScheduleResultsRoutePath(),
)
const isFairnessActive = computed(() => route.path === fairnessQuickPath)
const isRulesActive = computed(
  () => isOpsRoutePath(route.path) || isSetupEntryMode(route.query),
)

async function handleExitDemo() {
  await authStore.clearDemoSession()
  await router.push(PUBLIC_ROOT_ROUTE_PATH)
}
</script>
