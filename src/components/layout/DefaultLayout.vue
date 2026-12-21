<template>
  <div class="flex h-screen flex-col overflow-hidden [color-scheme:only_light]">
    <DemoTopBanner v-if="rbacStore.isDemo" />
    <n-layout class="min-h-0 flex-1">
      <div class="flex h-full flex-col">
        <n-layout-header
          bordered
          class="z-20 flex h-14 shrink-0 items-center border-b border-gray-200 bg-white shadow-none sm:h-16"
        >
          <AppContainer
            data-test="app-shell-header-container"
            class="h-full"
          >
            <Header />
          </AppContainer>
        </n-layout-header>
        <n-layout-content
          class="min-h-0 flex-1 overflow-auto py-4 sm:py-6"
        >
          <router-view />
        </n-layout-content>
      </div>
    </n-layout>
    <DemoReadOnlyModal />
  </div>
</template>

<script setup lang="ts">
import { NLayout, NLayoutHeader, NLayoutContent } from 'naive-ui'
import DemoReadOnlyModal from '@/components/demo/DemoReadOnlyModal.vue'
import DemoTopBanner from '@/components/demo/DemoTopBanner.vue'
import { useRbacStore } from '@/stores/rbac'
import AppContainer from './AppContainer.vue'
import Header from './Header.vue'

const rbacStore = useRbacStore()
</script>
