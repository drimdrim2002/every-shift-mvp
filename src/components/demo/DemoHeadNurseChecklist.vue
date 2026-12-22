<template>
  <div
    v-if="isDismissed"
    class="mb-4 flex justify-end"
  >
    <button
      data-test="demo-checklist-reopen"
      type="button"
      class="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
      @click="reopenChecklist"
    >
      <span>체험 가이드 다시 열기</span>
    </button>
  </div>

  <section
    v-else
    data-test="demo-head-nurse-checklist"
    aria-label="수간호사가 먼저 확인하는 3가지 질문"
    class="mb-5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 sm:px-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <span class="inline-flex shrink-0 items-center rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-white">
          체험 가이드
        </span>
        <h2 class="break-keep text-sm font-bold text-emerald-950">
          수간호사가 먼저 확인하는 3가지 질문
        </h2>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          data-test="demo-checklist-toggle"
          type="button"
          class="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
          :aria-expanded="!isCollapsed"
          @click="toggleCollapsed"
        >
          {{ isCollapsed ? '펼치기' : '접기' }}
        </button>
        <button
          data-test="demo-checklist-close"
          type="button"
          class="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
          aria-label="체험 가이드 닫기"
          @click="dismissChecklist"
        >
          닫기
        </button>
      </div>
    </div>

    <div
      v-show="!isCollapsed"
      class="mt-3 space-y-3"
    >
      <div class="grid gap-2 md:grid-cols-3">
        <button
          data-test="demo-question-preceptor"
          type="button"
          class="flex w-full cursor-pointer items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition"
          :class="
            activeQuestion === 'preceptor'
              ? 'border-emerald-600 bg-white text-emerald-950 shadow-sm ring-1 ring-emerald-500/30'
              : 'border-emerald-200/90 bg-white/85 text-slate-800 hover:border-emerald-400 hover:bg-white'
          "
          :aria-pressed="activeQuestion === 'preceptor'"
          @click="handlePreceptorQuestionClick"
        >
          <span class="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
            1
          </span>
          <span class="break-keep text-xs font-semibold leading-5 sm:text-[13px]">
            프리셉터 {{ pairCount }}쌍, 진짜 같이 근무하나요?
          </span>
        </button>

        <button
          data-test="demo-question-off-requests"
          type="button"
          class="flex w-full cursor-pointer items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition"
          :class="
            activeQuestion === 'offRequests'
              ? 'border-emerald-600 bg-white text-emerald-950 shadow-sm ring-1 ring-emerald-500/30'
              : 'border-emerald-200/90 bg-white/85 text-slate-800 hover:border-emerald-400 hover:bg-white'
          "
          :aria-pressed="activeQuestion === 'offRequests'"
          @click="handleOffRequestsQuestionClick"
        >
          <span class="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
            2
          </span>
          <span class="break-keep text-xs font-semibold leading-5 sm:text-[13px]">
            오프 {{ totalOffRequests }}건 중 미반영 {{ unfulfilledCount }}건은 왜인가요?
          </span>
        </button>

        <button
          data-test="demo-question-fairness"
          type="button"
          class="flex w-full cursor-pointer items-start gap-2 rounded-lg border border-emerald-200/90 bg-white/85 px-3 py-2.5 text-left text-slate-800 transition hover:border-emerald-400 hover:bg-white"
          @mouseenter="handleWarmFairness"
          @focus="handleWarmFairness"
          @click="handleFairnessQuestionClick"
        >
          <span class="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
            3
          </span>
          <span class="break-keep text-xs font-semibold leading-5 sm:text-[13px]">
            지난달 나이트 많이 한 사람, 이번 달 덜 했나요?
          </span>
        </button>
      </div>

      <div
        v-if="activeQuestion === 'preceptor'"
        data-test="demo-checklist-answer"
        class="rounded-lg border border-emerald-200 bg-white p-3"
      >
        <p class="break-keep text-xs font-semibold leading-5 text-emerald-900 sm:text-sm">
          {{ preceptorProofHeadline }}
        </p>
        <div
          v-if="preceptorPairs.length > 0"
          class="mt-2.5 flex flex-wrap gap-1.5"
        >
          <button
            v-for="pair in preceptorPairs"
            :key="pair.groupKey"
            data-test="demo-pair-pill"
            type="button"
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-900 transition hover:border-sky-400 hover:bg-sky-100"
            @click="handlePairPillClick(pair)"
          >
            <span>{{ pair.preceptorName }}({{ pair.preceptorEmployeeId }}) · {{ pair.precepteeName }}({{ pair.precepteeEmployeeId }})</span>
            <span class="rounded bg-white/80 px-1 py-0.5 text-[10px] font-semibold text-emerald-700">
              {{ pair.totalDays > 0 ? `${pair.matchedDays}/${pair.totalDays}` : '100%' }}
            </span>
          </button>
        </div>
      </div>

      <div
        v-else-if="activeQuestion === 'offRequests'"
        data-test="demo-checklist-answer"
        class="rounded-lg border border-emerald-200 bg-white p-3"
      >
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p class="break-keep text-xs font-semibold leading-5 text-slate-900 sm:text-sm">
            최소 인력·연속 근무 가이드라인 준수를 위해 자동 조정되었습니다.
            <span class="font-normal text-slate-600">
              (전체 {{ totalOffRequests }}건 중 {{ fulfilledOffRequests }}건 반영<template v-if="offReflectionRate !== null"> · {{ offReflectionRate }}%</template>)
            </span>
          </p>
          <button
            data-test="demo-open-off-request-modal"
            type="button"
            class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            @click="emit('open-off-request-modal')"
          >
            Off 요청 전체 상세 보기
          </button>
        </div>

        <ul
          v-if="unfulfilledOffItems.length > 0"
          class="mt-2.5 flex flex-wrap gap-1.5"
        >
          <li
            v-for="item in unfulfilledOffItems"
            :key="`${item.employeeId}-${item.date}`"
            data-test="demo-unfulfilled-off-item"
            class="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-950"
          >
            {{ formatShortDate(item.date) }} {{ item.employeeName }}({{ item.employeeCode }}) → {{ formatAssignmentLabel(item.actualAssignment) }}
          </li>
        </ul>
        <p
          v-else
          class="mt-2 text-xs text-emerald-700"
        >
          모든 Off 요청이 반영되었습니다.
        </p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type {
  DemoPreceptorPairProof,
  DemoUnfulfilledOffItem,
} from '@/utils/demoOnboarding'
import { prefetchDemoWorkPerformanceChunk } from '@/utils/demoPrefetch'

interface Props {
  preceptorPairs: DemoPreceptorPairProof[]
  unfulfilledOffItems: DemoUnfulfilledOffItem[]
  totalOffRequests: number
  fulfilledOffRequests: number
  offReflectionRate: number | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (
    e: 'inspect-preceptor-pairs',
    payload?: { employeeIds?: string[]; focusEmployeeId?: string },
  ): void
  (e: 'open-off-request-modal'): void
  (e: 'navigate-fairness'): void
}>()

const activeQuestion = ref<'preceptor' | 'offRequests' | null>(null)
const isCollapsed = ref(false)
const isDismissed = ref(false)

const pairCount = computed(() => props.preceptorPairs.length || 4)
const unfulfilledCount = computed(() =>
  Math.max(0, props.totalOffRequests - props.fulfilledOffRequests),
)
const allPairsFullMatch = computed(
  () => props.preceptorPairs.length > 0 && props.preceptorPairs.every((pair) => pair.isFullMatch),
)
const matchedPairCount = computed(
  () => props.preceptorPairs.filter((pair) => pair.isFullMatch).length,
)

const preceptorProofHeadline = computed(() => {
  if (props.preceptorPairs.length === 0) {
    return '아래 배정표에서 프리셉터·프리셉티 동반 배정 행을 강조했습니다.'
  }

  if (allPairsFullMatch.value) {
    return `${props.preceptorPairs.length}쌍 100% 동반 배정 — 모든 프리셉터·프리셉티 쌍의 근무 일정이 100% 일치합니다. 쌍 버튼을 눌러 배정표에서 바로 확인하세요.`
  }

  return `${props.preceptorPairs.length}쌍 중 ${matchedPairCount.value}쌍 100% 동반 배정 — 아래 배정표에서 강조된 행을 확인하세요.`
})

function formatShortDate(date: string): string {
  const parts = date.split('-')
  if (parts.length !== 3) {
    return date
  }
  return `${Number(parts[1])}/${Number(parts[2])}`
}

function formatAssignmentLabel(assignment: string): string {
  const trimmed = assignment.trim()
  return trimmed.length > 0 ? `${trimmed} 배정` : '미배정'
}

function handlePreceptorQuestionClick() {
  activeQuestion.value = 'preceptor'
  emit('inspect-preceptor-pairs')
}

function handlePairPillClick(pair: DemoPreceptorPairProof) {
  activeQuestion.value = 'preceptor'
  emit('inspect-preceptor-pairs', {
    employeeIds: [pair.preceptorId, pair.precepteeId],
    focusEmployeeId: pair.preceptorId,
  })
}

function handleOffRequestsQuestionClick() {
  activeQuestion.value =
    activeQuestion.value === 'offRequests' ? null : 'offRequests'
}

function handleWarmFairness() {
  prefetchDemoWorkPerformanceChunk()
}

function handleFairnessQuestionClick() {
  emit('navigate-fairness')
}

function toggleCollapsed() {
  isCollapsed.value = !isCollapsed.value
}

function dismissChecklist() {
  isDismissed.value = true
}

function reopenChecklist() {
  isDismissed.value = false
  isCollapsed.value = false
}
</script>
