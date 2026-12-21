import { computed, type ComputedRef } from 'vue'
import { getActivePinia } from 'pinia'
import { useDemoModalStore } from '@/stores/demoModal'
import { useRbacStore } from '@/stores/rbac'

export function useDemoGuard(): {
  isDemo: ComputedRef<boolean>
  guardDemoWrite: (actionLabel?: string) => boolean
  notifyDemoExcelDownloaded: () => void
} {
  const activePinia = getActivePinia()
  const rbacStore = activePinia ? useRbacStore(activePinia) : null
  const demoModalStore = activePinia ? useDemoModalStore(activePinia) : null

  const isDemo = computed(() => Boolean(rbacStore?.isDemo))

  function guardDemoWrite(actionLabel?: string): boolean {
    if (!isDemo.value) {
      return false
    }

    demoModalStore?.openReadOnlyModal(actionLabel)
    return true
  }

  function notifyDemoExcelDownloaded(): void {
    if (!isDemo.value) {
      return
    }

    demoModalStore?.openExcelDownloadedModal()
  }

  return {
    isDemo,
    guardDemoWrite,
    notifyDemoExcelDownloaded,
  }
}
