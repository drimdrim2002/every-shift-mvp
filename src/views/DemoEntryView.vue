<template>
  <div
    data-test="demo-entry-view"
    class="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 text-slate-900 [color-scheme:only_light]"
  >
    <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
      <div class="mx-auto flex justify-center">
        <BrandLogo size="md" />
      </div>

      <div
        v-if="!errorMessage"
        data-test="demo-entry-loading"
        class="mt-6 space-y-3"
      >
        <n-spin size="large" />
        <h1 class="text-lg font-bold text-slate-900">
          샘플 병동 근무표를 불러오고 있습니다
        </h1>
        <p class="break-keep text-sm leading-6 text-slate-600">
          로그인 없이 실제 병동 규칙으로 생성된 근무표와 공정성 지표를 바로 확인하실 수 있습니다.
        </p>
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

const router = useRouter()
const authStore = useAuthStore()

const errorMessage = ref<string | null>(null)
const retrying = ref(false)

async function enterDemoWorkspace() {
  errorMessage.value = null
  retrying.value = true

  try {
    const result = await authStore.startDemoSession()
    if (!result.success) {
      errorMessage.value = result.error
      return
    }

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
