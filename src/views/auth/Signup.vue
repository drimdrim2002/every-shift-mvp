<template>
  <AuthPageShell
    eyebrow="everyshift 시작하기"
    product-label="everyshift"
    title="회원가입"
    description="병원명을 직접 입력해 가입 신청하세요."
    variant="compact"
  >
    <n-card class="mx-auto w-full max-w-lg">
      <n-alert
        v-if="resultNextState === 'pending_approval'"
        type="info"
        class="mb-4"
      >
        가입 신청이 접수되었습니다. 관리자 승인 후 로그인할 수 있습니다.
      </n-alert>
      <n-alert
        v-else-if="resultNextState === 'active'"
        type="success"
        class="mb-4"
      >
        가입이 완료되었습니다. 로그인 페이지에서 바로 로그인할 수 있습니다.
      </n-alert>

      <SignupApplicationForm
        mode="password"
        :initial-role="initialRole"
        @completed="handleSignupCompleted"
        @cancel="moveToLogin"
        @state-reset="clearSignupState"
      />

      <SocialAuthOptions
        class="mt-4"
        intent="signup"
        :loading-provider="loadingProvider"
        @start-social="handleSocialStart"
      />

      <div
        data-test="signup-demo-callout"
        class="mt-5 border-t border-slate-100 pt-4 text-center text-xs leading-5 text-slate-600 sm:text-sm"
      >
        <span>가입 전에 실제 병동 샘플 근무표를 먼저 확인해 보세요 → </span>
        <n-button
          data-test="signup-to-demo"
          text
          type="primary"
          class="align-baseline font-semibold"
          @click="moveToDemo"
        >
          샘플 병동 바로 보기
        </n-button>
      </div>
    </n-card>
  </AuthPageShell>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NAlert, NButton, NCard } from 'naive-ui'
import AuthPageShell from '@/components/auth/AuthPageShell.vue'
import SignupApplicationForm from '@/components/auth/SignupApplicationForm.vue'
import SocialAuthOptions from '@/components/auth/SocialAuthOptions.vue'
import { LOGIN_ROUTE_PATH, PUBLIC_DEMO_ROUTE_PATH } from '@/constants/routes'
import { useAuthStore } from '@/stores/auth'
import type { SocialAuthProviderId } from '@/types/auth'
import type { SignupNextState, SignupRole } from '@/types/signup'
import { showError } from '@/utils/message'
import { signupSeoMeta } from '@/seo/siteMeta'
import { usePublicRouteSeo } from '@/seo/usePublicRouteSeo'

usePublicRouteSeo({ ...signupSeoMeta, noindex: true })

function resolveInitialSignupRole(value: unknown): SignupRole {
  return value === 'user' ? 'user' : 'admin'
}

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const initialRole = resolveInitialSignupRole(route.query.role)
const loadingProvider = ref<SocialAuthProviderId | null>(null)
const resultNextState = ref<SignupNextState | null>(null)

function handleSignupCompleted(nextState: SignupNextState) {
  resultNextState.value = nextState
}

function clearSignupState() {
  resultNextState.value = null
}

async function handleSocialStart(provider: SocialAuthProviderId) {
  loadingProvider.value = provider

  try {
    const result = await authStore.startOAuth(provider, 'signup')

    if (!result.success) {
      showError(result.error || '소셜 회원가입을 시작하지 못했습니다.')
    }
  } catch (error) {
    showError(error instanceof Error ? error.message : '소셜 회원가입을 시작하지 못했습니다.')
  } finally {
    loadingProvider.value = null
  }
}

function moveToLogin() {
  const suffix = resultNextState.value ? `?signupState=${resultNextState.value}` : ''
  router.push(`${LOGIN_ROUTE_PATH}${suffix}`)
}

function moveToDemo() {
  router.push(PUBLIC_DEMO_ROUTE_PATH)
}
</script>
