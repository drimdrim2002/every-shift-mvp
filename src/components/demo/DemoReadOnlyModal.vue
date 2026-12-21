<template>
  <n-modal
    :show="demoModalStore.isOpen"
    preset="card"
    :title="modalTitle"
    class="w-[calc(100vw-2rem)] max-w-md [color-scheme:only_light]"
    data-test="demo-readonly-modal"
    @update:show="handleVisibilityChange"
  >
    <div class="space-y-4">
      <p
        data-test="demo-readonly-modal-body"
        class="break-keep text-sm leading-6 text-slate-700"
      >
        <template v-if="demoModalStore.reason === 'excel_downloaded'">
          샘플 병동 근무표 엑셀 파일이 저장되었습니다. 본인 병동의 익명 엑셀로 직접 표를 뽑아보시려면 무료 세팅을 신청해 주세요.
        </template>
        <template v-else>
          현재 실제 병동 규칙으로 생성된
          <strong class="font-semibold text-slate-950">읽기 전용 샘플 화면</strong>입니다.
          본인 병동의 익명 엑셀로 직접 표를 뽑아보시려면 무료 세팅을 신청해 주세요.
        </template>
      </p>

      <div class="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-end">
        <n-button
          data-test="demo-modal-close"
          secondary
          @click="demoModalStore.close()"
        >
          계속 둘러보기
        </n-button>

        <a
          v-if="demoCtaUrl"
          data-test="demo-modal-cta"
          :href="demoCtaUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex min-h-9 items-center justify-center rounded-md bg-emerald-700 px-4 py-2 text-center text-sm font-semibold text-white transition hover:bg-emerald-800"
          @click="demoModalStore.close()"
        >
          무료 초안 세팅 / 피드백 신청하기
        </a>
        <RouterLink
          v-else
          data-test="demo-modal-cta"
          :to="fallbackSignupLocation"
          class="inline-flex min-h-9 items-center justify-center rounded-md bg-emerald-700 px-4 py-2 text-center text-sm font-semibold text-white transition hover:bg-emerald-800"
          @click="demoModalStore.close()"
        >
          무료 초안 세팅 / 피드백 신청하기
        </RouterLink>
      </div>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { NButton, NModal } from 'naive-ui'
import { getDemoCtaUrl } from '@/config/publicInquiry'
import { SIGNUP_ROUTE_PATH } from '@/constants/routes'
import { useDemoModalStore } from '@/stores/demoModal'

const demoModalStore = useDemoModalStore()
const demoCtaUrl = getDemoCtaUrl()

const fallbackSignupLocation: RouteLocationRaw = {
  path: SIGNUP_ROUTE_PATH,
  query: { role: 'admin' },
}

const modalTitle = computed(() =>
  demoModalStore.reason === 'excel_downloaded'
    ? '샘플 근무표 엑셀 다운로드 완료'
    : '읽기 전용 샘플 화면 안내',
)

function handleVisibilityChange(show: boolean) {
  if (!show) {
    demoModalStore.close()
  }
}
</script>
