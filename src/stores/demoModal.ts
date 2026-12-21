import { defineStore } from 'pinia'
import { ref } from 'vue'

export type DemoModalReason = 'read_only' | 'excel_downloaded'

export const useDemoModalStore = defineStore('demoModal', () => {
  const isOpen = ref(false)
  const reason = ref<DemoModalReason>('read_only')
  const attemptedAction = ref<string | null>(null)

  function openReadOnlyModal(actionLabel?: string) {
    reason.value = 'read_only'
    attemptedAction.value = actionLabel?.trim() || null
    isOpen.value = true
  }

  function openExcelDownloadedModal() {
    reason.value = 'excel_downloaded'
    attemptedAction.value = null
    isOpen.value = true
  }

  function close() {
    isOpen.value = false
  }

  return {
    isOpen,
    reason,
    attemptedAction,
    openReadOnlyModal,
    openExcelDownloadedModal,
    close,
  }
})
