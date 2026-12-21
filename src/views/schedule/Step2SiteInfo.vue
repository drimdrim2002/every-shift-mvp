<template>
  <AppContainer>
    <StepIndicator
      v-if="!isSetupEntry"
      :current-step="2"
    />

    <section
      v-if="isSetupEntry"
      class="mb-6 space-y-3"
    >
      <div>
        <h2 class="text-lg font-semibold text-slate-900">
          근무표 기준 장소
        </h2>
        <p class="mt-1 text-sm text-gray-500">
          근무표가 어느 장소를 기준으로 만들어지는지 먼저 정합니다.
        </p>
      </div>
      <SiteFoundationForm
        :model-value="orgStore.foundationSite"
        :saving="siteSaving"
        :status="siteStatus"
        :can-save="siteCanSave"
        @dirty-change="handleSiteDirtyChange"
        @save="handleSaveSites"
      />
    </section>

    <n-card :title="pageTitle">
      <p
        v-if="!isSetupEntry"
        class="mb-2 text-base text-gray-600"
      >
        {{ scheduleStore.basicInfo?.month }} 요일별 필요 인력을 확인하고 수정합니다
      </p>
      <div
        v-else
        class="mb-4"
      >
        <p class="text-base text-gray-600">
          요일마다 필요한 근무 인원을 입력합니다. 이 숫자가 매달 근무표를 만들 때 기본 기준이 됩니다.
        </p>
        <n-alert
          type="warning"
          class="mt-3"
        >
          이 설정은 이번 달만이 아니라 조직의 기본값에 적용됩니다.
        </n-alert>
      </div>
      <p
        v-if="!isSetupEntry"
        class="mb-4 text-sm text-gray-500"
      >
        이 단계는 저장만 해도 되고, 바로 다음 단계로 이어서 진행할 수도 있습니다.
        <span v-if="cameFromDashboard">
          대시보드에서 다시 열어 이어서 작업할 수도 있습니다.
        </span>
      </p>

      <div
        v-if="loading"
        class="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-4 py-10 text-center text-sm text-gray-500"
      >
        요일별 필요 인력을 불러오는 중입니다.
      </div>

      <template v-else>
        <n-alert
          v-if="primarySiteLabel"
          type="info"
          class="mb-4"
        >
          현재 근무표 기준 장소: {{ primarySiteLabel }}
        </n-alert>

        <div class="overflow-x-auto">
          <table class="w-full border-collapse border border-gray-300">
            <thead>
              <tr class="bg-gray-50">
                <th class="border border-gray-300 px-4 py-3 text-left font-semibold">
                  요일
                </th>
                <th
                  v-for="shift in shiftCodes"
                  :key="shift.code"
                  class="border border-gray-300 px-4 py-3 text-center font-semibold"
                  :style="{ backgroundColor: shift.colorCode + '20' }"
                >
                  <span
                    class="inline-flex items-center gap-1"
                    :style="{ color: shift.colorCode }"
                  >
                    <span
                      class="inline-block size-3 rounded"
                      :style="{ backgroundColor: shift.colorCode }"
                    />
                    {{ shift.code }} ({{ shift.name }})
                  </span>
                </th>
                <th class="border border-gray-300 bg-gray-100 px-4 py-3 text-center font-semibold">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="dayOfWeek in dayOrder"
                :key="dayOfWeek"
                class="hover:bg-gray-50"
              >
                <td class="border border-gray-300 px-4 py-3 font-medium">
                  {{ dayNames[dayOfWeek] }}
                </td>
                <td
                  v-for="shift in shiftCodes"
                  :key="shift.code"
                  class="border border-gray-300 p-2 text-center"
                >
                  <n-input-number
                    :value="getRequirement(dayOfWeek, shift.code)"
                    :min="0"
                    :precision="0"
                    :show-button="false"
                    class="w-full"
                    @update:value="(val) => setRequirement(dayOfWeek, shift.code, val)"
                  />
                </td>
                <td class="border border-gray-300 bg-gray-50 px-4 py-3 text-center font-bold">
                  {{ getDayTotal(dayOfWeek) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <n-alert
          v-if="isSetupEntry"
          type="warning"
          class="mt-6"
        >
          조직 전체에 적용되는 요일별 필요 인력을 입력하세요. 이 값은 이후 생성되는 근무표의 기준이 됩니다.
        </n-alert>
        <n-alert
          v-else
          type="info"
          class="mt-6"
        >
          각 요일별로 필요한 시프트별 인력 수를 입력하세요. 이 패턴이 해당 월의 모든 날짜에 적용됩니다.
        </n-alert>

        <!-- 버튼 -->
        <PageActionBar
          v-if="isSetupEntry"
          data-test="setup-action-bar"
        >
          <template #left>
            <n-button
              data-test="dashboard-return-button"
              size="medium"
              secondary
              :disabled="isSaving || loading"
              @click="handleReturnToDashboard"
            >
              대시보드로 돌아가기
            </n-button>
          </template>
          <template #right>
            <n-button
              size="medium"
              :disabled="isSaving || loading"
              @click="handleSave"
            >
              저장
            </n-button>
            <n-button
              type="primary"
              size="medium"
              :loading="isSaving || loading"
              @click="handleNext"
            >
              저장 후 직원 정보로 이동
            </n-button>
          </template>
        </PageActionBar>
        <div
          v-else
          class="flex items-center justify-between gap-3 pt-6"
        >
          <div class="flex gap-3">
            <n-button
              v-if="!cameFromDashboard"
              size="medium"
              :disabled="isSaving || loading"
              @click="handlePrev"
            >
              ← 이전
            </n-button>
            <n-button
              v-if="cameFromDashboard"
              size="medium"
              secondary
              :disabled="isSaving || loading"
              @click="handleReturnToDashboard"
            >
              근무표 관리로 돌아가기
            </n-button>
          </div>
          <div class="flex gap-3">
            <n-button
              size="medium"
              :disabled="isSaving || loading"
              @click="handleSave"
            >
              저장
            </n-button>
            <n-button
              type="primary"
              size="medium"
              :loading="isSaving || loading"
              @click="handleNext"
            >
              다음 단계 →
            </n-button>
          </div>
        </div>
      </template>
    </n-card>
  </AppContainer>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NCard, NButton, NAlert, NInputNumber } from 'naive-ui';
import AppContainer from '@/components/layout/AppContainer.vue';
import PageActionBar from '@/components/ui/PageActionBar.vue';
import StepIndicator from '@/components/schedule/StepIndicator.vue';
import SiteFoundationForm from '@/components/ops/SiteFoundationForm.vue';
import { useScheduleStore } from '@/stores/schedule';
import { useOrganizationStore } from '@/stores/organization';
import { updateSites } from '@/api/ops';
import { loadCanonicalSiteRequirements, replaceCanonicalSiteRequirements } from '@/api/employee';
import { getSchedulingShifts } from '@/api/shift';
import { showError, showInfo, showSuccess } from '@/utils/message';
import { useDemoGuard } from '@/composables/useDemoGuard';
import { buildScheduleEntryQuery, isSetupEntryMode } from '@/utils/scheduleEntryMode';
import { getAppHomeRoutePath, getScheduleStepRoutePath } from '@/constants/routes';
import type { SiteRequirementRow } from '@/types/excel';
import type { FoundationSaveState, SiteRequest } from '@/types/ops';
import { DAY_NAMES } from '@/types/excel';

const router = useRouter();
const route = useRoute();
const scheduleStore = useScheduleStore();
const orgStore = useOrganizationStore();
const { isDemo, guardDemoWrite } = useDemoGuard();

const dayNames = DAY_NAMES;
const dayOrder = [1, 2, 3, 4, 5, 6, 0]; // 월~일 순서

const isSaving = ref(false);
const siteSaving = ref(false);
const siteDirty = ref(false);
const siteSaveFailed = ref(false);
const loading = ref(true);
const baselineRequirementsSnapshot = ref('');
const isSetupEntry = computed(() => isSetupEntryMode(route.query));
const pageTitle = computed(() =>
  isSetupEntry.value ? '운영 준비 - 기준 장소와 근무 기준 설정' : '근무표 생성 - 요일별 인력 설정'
);
const setupOrganizationId = computed(
  () => orgStore.current?.id ?? orgStore.foundationSite?.organizationId ?? null
);
const resolvedOrganizationId = computed(() => {
  if (isSetupEntry.value) {
    return setupOrganizationId.value;
  }

  return scheduleStore.basicInfo?.organizationId ?? setupOrganizationId.value;
});

// 시프트 목록 (스토어에서 가져옴)
const shiftCodes = computed(() => {
  const shifts = isSetupEntry.value
    ? (orgStore.shifts || [])
    : (scheduleStore.basicInfo?.shifts || orgStore.shifts || []);
  return getSchedulingShifts(shifts)
    .map((s) => ({
      code: s.code,
      name: s.name,
      colorCode: s.colorCode,
    }));
});

const primarySiteLabel = computed(() => {
  const primarySite =
    orgStore.foundationSite?.isActive && orgStore.foundationSite?.isScheduleActive
      ? orgStore.foundationSite
      : null;

  if (!primarySite) {
    return '';
  }

  return `${primarySite.name} (${primarySite.code})`;
});

const hasSavedSetupSite = computed(() => {
  const site = orgStore.foundationSite;
  return Boolean(
    site?.isActive
    && site?.isScheduleActive
    && site.code.trim()
    && site.name.trim()
  );
});

function hasSiteFoundationValue(): boolean {
  const site = orgStore.foundationSite;
  return Boolean(site?.code.trim() && site?.name.trim());
}

function resolveSaveState(options: {
  saving: boolean;
  dirty: boolean;
  failed: boolean;
  hasValue: boolean;
}): FoundationSaveState {
  if (options.saving) {
    return 'saving';
  }

  if (options.failed && options.dirty) {
    return 'error';
  }

  if (options.dirty) {
    return 'dirty';
  }

  return options.hasValue ? 'saved' : 'empty';
}

const siteStatus = computed(() => resolveSaveState({
  saving: siteSaving.value,
  dirty: siteDirty.value,
  failed: siteSaveFailed.value,
  hasValue: hasSiteFoundationValue(),
}));

const siteCanSave = computed(() => siteDirty.value && !siteSaving.value);

const cameFromDashboard = computed(() => route.query.from === 'dashboard');

// 가로형 데이터: Record<dayOfWeek, Record<shiftCode, requiredCount>>
const horizontalData = reactive<Record<number, Record<string, number>>>({
  0: {},
  1: {},
  2: {},
  3: {},
  4: {},
  5: {},
  6: {},
});

onMounted(async () => {
  if (!isSetupEntry.value && !scheduleStore.basicInfo) {
    router.push(getScheduleStepRoutePath(1));
    return;
  }

  loading.value = true;

  try {
    const organizationId = resolvedOrganizationId.value;

    // 1. Supabase에서 기존 데이터 로드
    if (organizationId) {
      const savedRequirements = await loadCanonicalSiteRequirements(organizationId);

      // 2. 데이터가 있으면 변환하여 표시
      if (savedRequirements && savedRequirements.length > 0) {
        convertVerticalToHorizontal(savedRequirements);
        // 스토어에도 저장
        scheduleStore.setSiteRequirements(savedRequirements);
        setBaselineRequirementsSnapshot(savedRequirements);
      } else {
        if (isSetupEntry.value) {
          // setup mode always starts from canonical defaults, not wizard memory.
          initDefaultValues();
          setBaselineRequirementsSnapshot(convertHorizontalToVertical());
        } else {
          // 3. 스케줄 스토어 확인 (메모리에 있을 수도 있음)
          const siteReqs = scheduleStore.siteRequirements;
          if (siteReqs && Array.isArray(siteReqs) && siteReqs.length > 0) {
            convertVerticalToHorizontal(siteReqs as SiteRequirementRow[]);
            setBaselineRequirementsSnapshot(siteReqs as SiteRequirementRow[]);
          } else {
            // 4. 아무것도 없으면 기본값 초기화
            initDefaultValues();
            setBaselineRequirementsSnapshot(convertHorizontalToVertical());
          }
        }
      }
    } else {
      initDefaultValues();
      setBaselineRequirementsSnapshot(convertHorizontalToVertical());
    }
  } catch (error) {
    console.error('[Step2SiteInfo] Load error:', error);
    showError('기존 데이터를 불러오는 중 오류가 발생했습니다.');
    // 오류 발생 시 기본값으로 초기화
    initDefaultValues();
    setBaselineRequirementsSnapshot(convertHorizontalToVertical());
  } finally {
    loading.value = false;
  }
});

/**
 * 세로형 데이터 → 가로형 변환
 */
function convertVerticalToHorizontal(verticalData: SiteRequirementRow[]) {
  // 초기화
  for (let day = 0; day < 7; day++) {
    horizontalData[day] = {};
  }

  // 세로형 데이터를 순회하며 가로형으로 변환
  verticalData.forEach((row) => {
    if (!horizontalData[row.dayOfWeek]) {
      horizontalData[row.dayOfWeek] = {};
    }
    // Type assertion or check
    const dayData = horizontalData[row.dayOfWeek];
    if (dayData) {
      dayData[row.shiftCode.toUpperCase()] = normalizeRequirementValue(row.requiredCount);
    }
  });
}

/**
 * 가로형 데이터 → 세로형 변환
 */
function convertHorizontalToVertical(): SiteRequirementRow[] {
  const result: SiteRequirementRow[] = [];

  dayOrder.forEach((dayOfWeek) => {
    const dayName = dayNames[dayOfWeek] as string; // Assert string
    const dayData = horizontalData[dayOfWeek] || {};

    shiftCodes.value.forEach((shift) => {
      result.push({
        dayOfWeek,
        dayName,
        shiftCode: shift.code.toUpperCase(),
        requiredCount: dayData[shift.code.toUpperCase()] || 0,
      });
    });
  });

  return result;
}

function serializeSiteRequirements(rows: SiteRequirementRow[]): string {
  return JSON.stringify(
    rows
      .map((row) => ({
        dayOfWeek: row.dayOfWeek,
        shiftCode: row.shiftCode.toUpperCase(),
        requiredCount: normalizeRequirementValue(row.requiredCount),
      }))
      .sort((left, right) => {
        if (left.dayOfWeek !== right.dayOfWeek) {
          return left.dayOfWeek - right.dayOfWeek;
        }

        return left.shiftCode.localeCompare(right.shiftCode);
      })
  );
}

function setBaselineRequirementsSnapshot(rows: SiteRequirementRow[]) {
  baselineRequirementsSnapshot.value = serializeSiteRequirements(rows);
}

/**
 * 기본값 초기화
 */
function initDefaultValues() {
  for (let day = 0; day < 7; day++) {
    horizontalData[day] = {};
    shiftCodes.value.forEach((shift) => {
      const dayData = horizontalData[day];
      if (dayData) {
        dayData[shift.code.toUpperCase()] = 0;
      }
    });
  }
}

/**
 * 요일/시프트별 값 가져오기
 */
function getRequirement(dayOfWeek: number, shiftCode: string): number {
  return horizontalData[dayOfWeek]?.[shiftCode.toUpperCase()] || 0;
}

/**
 * 요일/시프트별 값 설정
 */
function setRequirement(dayOfWeek: number, shiftCode: string, value: number | null) {
  if (!horizontalData[dayOfWeek]) {
    horizontalData[dayOfWeek] = {};
  }
  horizontalData[dayOfWeek][shiftCode.toUpperCase()] = normalizeRequirementValue(value);
}

/**
 * 요일별 총합 계산
 */
function getDayTotal(dayOfWeek: number): number {
  const dayData = horizontalData[dayOfWeek] || {};
  return Object.values(dayData).reduce((sum, val) => sum + (val || 0), 0);
}

function normalizeRequirementValue(value: number | null): number {
  if (value === null || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

const hasChanges = computed(() => {
  return serializeSiteRequirements(convertHorizontalToVertical()) !== baselineRequirementsSnapshot.value;
});

function validateBeforeSave(): string | null {
  for (const dayOfWeek of dayOrder) {
    for (const shift of shiftCodes.value) {
      const count = getRequirement(dayOfWeek, shift.code);
      if (!Number.isInteger(count) || count < 0) {
        return `${dayNames[dayOfWeek]} 요일의 ${shift.code} 값은 0 이상의 정수여야 합니다.`;
      }
    }

    if (getDayTotal(dayOfWeek) === 0) {
      return `${dayNames[dayOfWeek]} 요일의 총 필요 인원은 1명 이상이어야 합니다.`;
    }
  }

  return null;
}

function handleReturnToDashboard() {
  if (hasChanges.value || (isSetupEntry.value && siteDirty.value)) {
    showInfo(
      isSetupEntry.value
        ? '변경된 데이터가 있습니다. 저장 후 이동하세요.'
        : '변경된 데이터가 있습니다. 저장 후 진행하세요'
    );
    return;
  }

  scheduleStore.reset();
  router.push(getAppHomeRoutePath());
}

function handleSiteDirtyChange(isDirty: boolean) {
  siteDirty.value = isDirty;
  if (!isDirty) {
    siteSaveFailed.value = false;
  }
}

async function handleSaveSites(value: SiteRequest) {
  if (guardDemoWrite('기준 장소 저장')) {
    return;
  }
  const organizationId = resolvedOrganizationId.value;

  if (!organizationId) {
    showError('조직 정보를 찾을 수 없습니다. 다시 시도해주세요.');
    return;
  }

  siteSaveFailed.value = false;
  siteSaving.value = true;

  try {
    const saved = await updateSites({
      organizationId,
      site: value,
    });
    orgStore.updateFoundationSiteCache?.(saved.site);
    siteDirty.value = false;
    showSuccess('근무표 기준 장소가 저장되었습니다.');
  } catch (error) {
    siteSaveFailed.value = true;
    const errorMessage = error instanceof Error ? error.message : '근무표 기준 장소 저장에 실패했습니다.';
    showError(errorMessage);
  } finally {
    siteSaving.value = false;
  }
}

function handlePrev() {
  scheduleStore.prevStep();
  router.push(getScheduleStepRoutePath(1));
}

function navigateToStep3() {
  if (isSetupEntry.value) {
    router.push({
      path: getScheduleStepRoutePath(3),
      query: buildScheduleEntryQuery('setup'),
    });
    return;
  }

  if (cameFromDashboard.value) {
    router.push({
      path: getScheduleStepRoutePath(3),
      query: {
        from: 'dashboard',
      },
    });
    return;
  }

  router.push(getScheduleStepRoutePath(3));
}

/**
 * 저장 수행
 */
async function saveRequirements(): Promise<boolean> {
  const organizationId = resolvedOrganizationId.value;

  if (!organizationId) {
    showError('기본 정보가 없습니다. 다시 시도해주세요.');
    return false;
  }

  isSaving.value = true;

  try {
    const validationError = validateBeforeSave();
    if (validationError) {
      showError(validationError);
      return false;
    }

    // 가로형 → 세로형 변환
    const verticalData = convertHorizontalToVertical();

    // Supabase에 저장
    await replaceCanonicalSiteRequirements(organizationId, verticalData);

    // Schedule Store 업데이트
    scheduleStore.setSiteRequirements(verticalData);
    setBaselineRequirementsSnapshot(verticalData);

    // 성공 메시지 표시
    showSuccess('요일별 인력이 저장되었습니다.');
    return true;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : '저장 중 오류가 발생했습니다.';
    showError(errorMessage);
    return false;
  } finally {
    isSaving.value = false;
  }
}

/**
 * 저장 버튼 핸들러
 */
async function handleSave() {
  if (guardDemoWrite('요일별 인력 기준 저장')) {
    return;
  }
  if (!hasChanges.value) {
    showInfo('변경된 데이터가 없습니다');
    return;
  }

  await saveRequirements();
}

async function handleNext() {
  if (isDemo.value) {
    if (siteDirty.value || hasChanges.value) {
      guardDemoWrite('근무 기준 저장');
      return;
    }
    if (isSetupEntry.value) {
      navigateToStep3();
      return;
    }
    guardDemoWrite('새 근무표 생성');
    return;
  }
  if (isSetupEntry.value) {
    if (siteDirty.value) {
      showInfo('변경된 기준 장소가 있습니다. 저장 후 이동하세요.');
      return;
    }

    if (!hasSavedSetupSite.value) {
      showError('근무표 기준 장소를 먼저 저장해주세요.');
      return;
    }

    const validationError = validateBeforeSave();
    if (validationError) {
      showError(validationError);
      return;
    }

    if (!hasChanges.value) {
      navigateToStep3();
      return;
    }

    const saved = await saveRequirements();
    if (!saved) return;

    navigateToStep3();
    return;
  }

  if (!scheduleStore.basicInfo) {
    showError('기본 정보가 없습니다. 다시 시도해주세요.');
    return;
  }

  if (!hasChanges.value) {
    scheduleStore.nextStep();
    navigateToStep3();
    return;
  }

  const saved = await saveRequirements();
  if (!saved) return;

  scheduleStore.nextStep();
  navigateToStep3();
}
</script>
