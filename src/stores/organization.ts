import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '@/api/supabase'
import * as organizationApi from '@/api/organization'
import * as opsApi from '@/api/ops'
import * as shiftApi from '@/api/shift'
import { useRbacStore } from '@/stores/rbac'
import type { Organization } from '@/types/organization'
import type { Employee } from '@/types/employee'
import type { Shift } from '@/types/shift'
import type {
  OrganizationProfileResponse,
  ShiftsConstraintsResponse,
  SiteResponse,
} from '@/types/ops'
import {
  resolveAuthScope,
  type AuthScope,
} from '@/utils/authScope'
import { sortByEmployeeId } from '@/utils/employeeRosterMapping'

// Supabase 응답 타입 정의 (snake_case)
interface OrganizationRow {
  id: string
  name: string
  type: string
  created_at?: string
  updated_at?: string
}

interface EmployeeRow {
  id: string
  organization_id: string
  employee_id: string
  name: string
  available_shifts: string[]
  rank_code?: string | null
  preceptor_id?: string | null
  created_at?: string
  updated_at?: string
}

interface ShiftRow {
  id: string
  organization_id: string
  code: string
  name: string
  color_code: string
  start_time: string | null
  end_time: string | null
  created_at?: string
}

function resolveSelectedOrganizationId(explicitOrgId?: string): string {
  const rbacStore = useRbacStore()
  const activeOrganizationIds = new Set(
    [rbacStore.selectedOrganizationId, rbacStore.effectiveMembership?.organizationId].filter(
      (organizationId): organizationId is string => Boolean(organizationId),
    ),
  )
  const trimmedExplicitOrgId = explicitOrgId?.trim()

  if (trimmedExplicitOrgId) {
    if (activeOrganizationIds.has(trimmedExplicitOrgId)) {
      return trimmedExplicitOrgId
    }

    throw new Error('선택한 조직에 접근할 수 없습니다.')
  }

  const selectedOrganizationId =
    rbacStore.selectedOrganizationId ?? rbacStore.effectiveMembership?.organizationId ?? null

  if (!selectedOrganizationId) {
    throw new Error('접근 가능한 조직 정보가 없습니다.')
  }

  return selectedOrganizationId
}

export const useOrganizationStore = defineStore('organization', () => {
  const current = ref<Organization | null>(null)
  const employees = ref<Employee[]>([])
  const shifts = ref<Shift[]>([])
  const loading = ref(false)
  const foundationProfile = ref<OrganizationProfileResponse | null>(null)
  const foundationSite = ref<SiteResponse | null>(null)
  const foundationShiftsConstraints = ref<ShiftsConstraintsResponse | null>(null)
  const foundationLoading = ref(false)

  async function fetchOrganizationById(orgId: string): Promise<OrganizationRow | null> {
    const { data, error } = await supabase
      .from('organizations')
      .select('*')
      .eq('id', orgId)
      .limit(1)

    if (error) throw error

    return (data as OrganizationRow[])[0] ?? null
  }

  async function resolveOrganization(orgId?: string): Promise<{
    organization: OrganizationRow
    authScope: AuthScope | null
  }> {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()

    if (sessionError) throw sessionError

    const sessionUser = sessionData.session?.user
    const authScope = resolveAuthScope(sessionUser)
    const resolvedOrgId = resolveSelectedOrganizationId(orgId)

    const organization = await fetchOrganizationById(resolvedOrgId)

    if (!organization) {
      throw new Error('선택한 조직을 찾을 수 없습니다.')
    }

    return {
      organization,
      authScope,
    }
  }

  /**
   * 조직 정보 로드 (직원, 시프트 포함)
   */
  async function loadOrganization(orgId?: string) {
    loading.value = true
    try {
      // 조직 정보
      const resolved = await resolveOrganization(orgId)
      const org = resolved.organization
      const resolvedOrgId = org.id

      current.value = {
        id: org.id,
        name: org.name,
        type: org.type,
        createdAt: org.created_at,
        updatedAt: org.updated_at,
        foundation: resolved.authScope?.foundation ?? null,
      }

      // 직원 목록 및 시프트 정의 병렬 조회
      const [
        { data: empData, error: empError },
        { data: shiftData, error: shiftError },
      ] = await Promise.all([
        supabase
          .from('employees')
          .select('*')
          .eq('organization_id', resolvedOrgId)
          .order('employee_id', { ascending: true }),
        supabase
          .from('shifts')
          .select('*')
          .eq('organization_id', resolvedOrgId),
      ])

      if (empError) throw empError
      if (shiftError) throw shiftError

      // Snake_case to camelCase 변환
      employees.value = sortByEmployeeId(
        (empData as EmployeeRow[]).map((emp) => ({
          id: emp.id,
          organizationId: emp.organization_id,
          employeeId: emp.employee_id,
          name: emp.name,
          availableShifts: emp.available_shifts,
          rankCode: emp.rank_code ?? null,
          preceptorId: emp.preceptor_id ?? null,
          createdAt: emp.created_at,
          updatedAt: emp.updated_at,
        })),
      )

      // Snake_case to camelCase 변환
      // hh:mm:ss 형태를 hh:mm로 변환
      const formatTime = (time: string | null): string | null => {
        if (!time) return null
        const parts = time.split(':')
        return `${parts[0]}:${parts[1]}`
      }

      shifts.value = (shiftData as ShiftRow[]).map((shift) => ({
        id: shift.id,
        organizationId: shift.organization_id,
        code: shift.code,
        name: shift.name,
        colorCode: shift.color_code,
        startTime: formatTime(shift.start_time),
        endTime: formatTime(shift.end_time),
        createdAt: shift.created_at,
      }))

      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    } finally {
      loading.value = false
    }
  }

  async function loadFoundationData(orgId?: string) {
    const organizationId = orgId ?? current.value?.id ?? null

    if (!organizationId) {
      return { success: false, error: '기본 설정을 불러올 조직이 없습니다.' }
    }

    foundationLoading.value = true

    try {
      const [profile, sites, shiftsConstraints] = await Promise.all([
        opsApi.getOrganizationProfile(organizationId),
        opsApi.getSites(organizationId),
        opsApi.getShiftsConstraints(organizationId),
      ])

      foundationProfile.value = profile
      foundationSite.value = sites.site
      foundationShiftsConstraints.value = shiftsConstraints

      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    } finally {
      foundationLoading.value = false
    }
  }

  function updateFoundationProfileCache(profile: OrganizationProfileResponse) {
    foundationProfile.value = profile

    if (current.value) {
      current.value = {
        ...current.value,
        name: profile.name,
        type: profile.type,
        foundation: {
          currentStepKey: current.value.foundation?.currentStepKey ?? 'organization_profile',
          organizationInfoConfirmedAt:
            current.value.foundation?.organizationInfoConfirmedAt ?? new Date().toISOString(),
          organizationInfoConfirmedBy: current.value.foundation?.organizationInfoConfirmedBy ?? null,
        },
      }
    }
  }

  function updateFoundationSiteCache(site: SiteResponse | null) {
    foundationSite.value = site
  }

  /**
   * 새 조직 생성
   */
  async function createOrganization(orgData: Omit<Organization, 'id' | 'createdAt' | 'updatedAt'>) {
    loading.value = true
    try {
      const newOrg = await organizationApi.createOrganization(orgData)
      current.value = newOrg
      employees.value = []
      shifts.value = []
      return { success: true, organization: newOrg }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    } finally {
      loading.value = false
    }
  }

  /**
   * 현재 조직 수정
   */
  async function updateCurrentOrganization(orgData: Partial<Omit<Organization, 'id' | 'createdAt' | 'updatedAt'>>) {
    if (!current.value) {
      return { success: false, error: '수정할 조직이 선택되지 않았습니다.' }
    }

    loading.value = true
    try {
      await organizationApi.updateOrganization(current.value.id, orgData)
      // 로컬 상태 업데이트
      current.value = {
        ...current.value,
        ...orgData,
      }
      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    } finally {
      loading.value = false
    }
  }

  /**
   * 시프트만 로드
   */
  async function loadShifts(orgId: string) {
    try {
      const loadedShifts = await shiftApi.loadShifts(orgId)
      shifts.value = loadedShifts
      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    }
  }

  /**
   * 시프트 추가
   */
  async function addShift(shiftData: Omit<Shift, 'id' | 'organizationId' | 'createdAt'>) {
    if (!current.value) {
      return { success: false, error: '조직이 선택되지 않았습니다.' }
    }

    try {
      const newShift = await shiftApi.createShift(current.value.id, shiftData)
      shifts.value = [...shifts.value, newShift]
      return { success: true, shift: newShift }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    }
  }

  /**
   * 시프트 수정
   */
  async function updateShift(
    shiftId: string,
    shiftData: Partial<Omit<Shift, 'id' | 'organizationId' | 'createdAt'>>
  ) {
    try {
      await shiftApi.updateShift(shiftId, shiftData)
      // 로컬 상태 업데이트
      shifts.value = shifts.value.map((shift) =>
        shift.id === shiftId ? { ...shift, ...shiftData } : shift
      )
      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    }
  }

  /**
   * 시프트 삭제
   */
  async function deleteShift(shiftId: string) {
    try {
      await shiftApi.deleteShift(shiftId)
      // 로컬 상태에서 제거
      shifts.value = shifts.value.filter((shift) => shift.id !== shiftId)
      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    }
  }

  /**
   * 모든 시프트를 새 목록으로 교체
   */
  async function replaceAllShifts(newShifts: Omit<Shift, 'id' | 'organizationId' | 'createdAt'>[]) {
    if (!current.value) {
      return { success: false, error: '조직이 선택되지 않았습니다.' }
    }

    try {
      const replacedShifts = await shiftApi.replaceAllShifts(current.value.id, newShifts)
      shifts.value = replacedShifts
      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    }
  }

  /**
   * 로컬 시프트 추가 (DB 저장 없이)
   */
  function addLocalShift(shiftData: Omit<Shift, 'id' | 'organizationId' | 'createdAt'>) {
    const tempShift: Shift = {
      ...shiftData,
      id: `temp-${Date.now()}`,
      organizationId: current.value?.id || '',
    }
    shifts.value = [...shifts.value, tempShift]
    return tempShift
  }

  /**
   * 로컬 시프트 수정 (DB 저장 없이)
   */
  function updateLocalShift(shiftId: string, shiftData: Partial<Omit<Shift, 'id' | 'organizationId' | 'createdAt'>>) {
    shifts.value = shifts.value.map((shift) =>
      shift.id === shiftId ? { ...shift, ...shiftData } : shift
    )
  }

  /**
   * 로컬 시프트 삭제 (DB 저장 없이)
   */
  function deleteLocalShift(shiftId: string) {
    shifts.value = shifts.value.filter((shift) => shift.id !== shiftId)
  }

  /**
   * 스토어 초기화
   */
  function resetContext() {
    current.value = null
    employees.value = []
    shifts.value = []
    loading.value = false
    foundationProfile.value = null
    foundationSite.value = null
    foundationShiftsConstraints.value = null
    foundationLoading.value = false
  }

  const resetStore = resetContext

  return {
    // State
    current,
    employees,
    shifts,
    loading,
    foundationProfile,
    foundationSite,
    foundationShiftsConstraints,
    foundationLoading,
    // Actions - Organization
    loadOrganization,
    loadFoundationData,
    updateFoundationProfileCache,
    updateFoundationSiteCache,
    createOrganization,
    updateCurrentOrganization,
    // Actions - Shifts (DB)
    loadShifts,
    addShift,
    updateShift,
    deleteShift,
    replaceAllShifts,
    // Actions - Shifts (Local only)
    addLocalShift,
    updateLocalShift,
    deleteLocalShift,
    // Actions - Reset
    resetContext,
    resetStore,
  }
})
