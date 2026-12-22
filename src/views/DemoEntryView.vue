<template>
  <div
    data-test="demo-entry-view"
    class="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10 text-slate-900 [color-scheme:only_light]"
  >
    <div class="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
      <div class="mx-auto flex justify-center">
        <BrandLogo size="md" />
      </div>

      <div
        v-if="!errorMessage"
        data-test="demo-entry-loading"
        class="mt-5 space-y-5"
      >
        <div class="space-y-2">
          <span class="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200">
            읽기 전용 샘플 병동 체험
          </span>
          <h1 class="break-keep text-lg font-bold text-slate-900 sm:text-xl">
            종합병원 · 내과계 병동 근무표를 준비하고 있습니다
          </h1>
          <p class="break-keep text-sm leading-6 text-slate-600">
            로그인 없이 아래 병동 조건으로 생성된 5월 확정 근무표를 바로 확인하실 수 있습니다.
          </p>
        </div>

        <div
          data-test="demo-entry-ward-summary"
          class="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-left sm:grid-cols-2"
        >
          <div class="rounded-lg bg-white px-3 py-2.5 ring-1 ring-slate-200/70">
            <p class="text-xs font-medium text-slate-500">
              간호사 인력
            </p>
            <p class="mt-0.5 text-sm font-bold text-slate-900">
              간호사 19명
            </p>
            <p class="text-[11px] text-slate-500">
              N01~N19 · 3교대(D/E/N)
            </p>
          </div>
          <div class="rounded-lg bg-white px-3 py-2.5 ring-1 ring-slate-200/70">
            <p class="text-xs font-medium text-slate-500">
              교육 동반 배정
            </p>
            <p class="mt-0.5 text-sm font-bold text-slate-900">
              프리셉터 4쌍
            </p>
            <p class="text-[11px] text-slate-500">
              동일 근무 동반 배정
            </p>
          </div>
          <div class="rounded-lg bg-white px-3 py-2.5 ring-1 ring-slate-200/70">
            <p class="text-xs font-medium text-slate-500">
              희망 휴무 반영
            </p>
            <p class="mt-0.5 text-sm font-bold text-slate-900">
              오프 요청 50건
            </p>
            <p class="text-[11px] text-slate-500">
              2026년 5월 희망 휴무
            </p>
          </div>
          <div class="rounded-lg bg-white px-3 py-2.5 ring-1 ring-slate-200/70">
            <p class="text-xs font-medium text-slate-500">
              준수 기준
            </p>
            <p class="mt-0.5 text-sm font-bold text-slate-900">
              복지부 가이드라인
            </p>
            <p class="text-[11px] text-slate-500">
              연속 근무·야간 휴식 준수
            </p>
          </div>
        </div>

        <ol
          data-test="demo-entry-progress"
          class="flex items-center justify-center gap-3 text-xs font-medium sm:gap-4"
        >
          <li
            class="inline-flex items-center gap-1.5"
            :class="loadingStage === 'auth' ? 'text-emerald-800' : 'text-emerald-700'"
          >
            <n-spin
              v-if="loadingStage === 'auth'"
              size="small"
            />
            <span
              v-else
              class="inline-flex size-4 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white"
              aria-hidden="true"
            >
              ✓
            </span>
            <span>샘플 세션 준비</span>
          </li>
          <span
            class="h-px w-6 bg-slate-200"
            aria-hidden="true"
          />
          <li
            class="inline-flex items-center gap-1.5"
            :class="loadingStage === 'loading_schedule' ? 'text-emerald-800' : 'text-slate-400'"
          >
            <n-spin
              v-if="loadingStage === 'loading_schedule'"
              size="small"
            />
            <span
              v-else
              class="inline-flex size-4 items-center justify-center rounded-full border border-slate-300 text-[10px]"
              aria-hidden="true"
            >
              2
            </span>
            <span>5월 확정 근무표 불러오는 중</span>
          </li>
        </ol>
      </div>

      <div
        v-else
        data-test="demo-entry-error"
        class="mt-6 space-y-4"
      >
        <div class="rounded-lg border border-amber-200 bg-amber-50 p-4 text-left">
          <h1 class="text-base font-bold text-slate-900">
            샘플 병동 화면을 잠시 불러오지 못했습니다
          </h1>
          <p class="mt-1 break-keep text-sm leading-6 text-slate-700">
            {{ errorMessage }}
          </p>
        </div>

        <div class="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <n-button
            data-test="demo-entry-retry"
            type="primary"
            :loading="retrying"
            @click="enterDemoWorkspace"
          >
            다시 시도
          </n-button>
          <n-button
            data-test="demo-entry-home"
            secondary
            @click="goHome"
          >
            홈으로 돌아가기
          </n-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NSpin } from 'naive-ui'
import BrandLogo from '@/components/brand/BrandLogo.vue'
import {
  PUBLIC_ROOT_ROUTE_PATH,
  getScheduleResultsRoutePath,
  getScheduleStep5RoutePath,
} from '@/constants/routes'
import { useAuthStore } from '@/stores/auth'
import {
  prefetchDemoRouteChunks,
  prewarmDemoEdgeFunctions,
} from '@/utils/demoPrefetch'

const router = useRouter()
const authStore = useAuthStore()

const errorMessage = ref<string | null>(null)
const retrying = ref(false)
const loadingStage = ref<'auth' | 'loading_schedule'>('auth')

async function enterDemoWorkspace() {
  errorMessage.value = null
  retrying.value = true
  loadingStage.value = 'auth'

  prefetchDemoRouteChunks()
  prewarmDemoEdgeFunctions({ includePhase2Schedule: true })

  try {
    const result = await authStore.startDemoSession()
    if (!result.success) {
      errorMessage.value = result.error
      return
    }

    loadingStage.value = 'loading_schedule'

    const targetPath = result.defaultScheduleKey
      ? getScheduleStep5RoutePath(result.defaultScheduleKey)
      : getScheduleResultsRoutePath()

    await router.replace(targetPath)
  } catch (error: unknown) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : '샘플 병동 화면을 준비하지 못했습니다. 잠시 후 다시 시도해주세요.'
  } finally {
    retrying.value = false
  }
}

function goHome() {
  void router.push(PUBLIC_ROOT_ROUTE_PATH)
}

onMounted(() => {
  void enterDemoWorkspace()
})
</script>
