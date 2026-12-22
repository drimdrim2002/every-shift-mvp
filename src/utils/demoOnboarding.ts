import type { Employee } from '@/types/employee'
import type {
  AssignmentMap,
  CommentMap,
  ConstraintMap,
  ScheduleOffRequestResult,
} from '@/types/schedule'
import { buildEmployeeOffRequestRows } from '@/utils/employeeResultDetail'
import {
  getPreceptorPairDisplayMeta,
  orderEmployeesForPreceptorPairs,
} from '@/utils/preceptorPairDisplayOrder'

export interface DemoPreceptorPairProof {
  groupKey: string
  preceptorId: string
  preceptorName: string
  preceptorEmployeeId: string
  precepteeId: string
  precepteeName: string
  precepteeEmployeeId: string
  matchedDays: number
  totalDays: number
  isFullMatch: boolean
}

export interface DemoUnfulfilledOffItem {
  employeeId: string
  employeeCode: string
  employeeName: string
  date: string
  actualAssignment: string
  reason: string | null
}

function normalizeShiftCode(code: string | null | undefined): string {
  const trimmed = code?.trim() ?? ''
  return trimmed.length > 0 ? trimmed.toUpperCase() : 'O'
}

export function buildDemoPreceptorPairProofs(
  employees: Employee[],
  assignments: AssignmentMap,
  month: string,
): DemoPreceptorPairProof[] {
  const orderedEmployees = orderEmployeesForPreceptorPairs(employees)
  const metaByEmployeeId = getPreceptorPairDisplayMeta(employees)
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]))
  const monthPrefix = month.trim() ? `${month.trim()}-` : ''
  const seenGroupKeys = new Set<string>()
  const proofs: DemoPreceptorPairProof[] = []

  for (const employee of orderedEmployees) {
    const meta = metaByEmployeeId[employee.id]
    if (!meta || meta.role !== 'preceptor' || seenGroupKeys.has(meta.groupKey)) {
      continue
    }

    const preceptee = employeeById.get(meta.peerId)
    if (!preceptee) {
      continue
    }

    seenGroupKeys.add(meta.groupKey)

    const preceptorMap = assignments[employee.id] ?? {}
    const precepteeMap = assignments[preceptee.id] ?? {}
    const relevantDates = new Set<string>()

    for (const date of Object.keys(preceptorMap)) {
      if (!monthPrefix || date.startsWith(monthPrefix)) {
        relevantDates.add(date)
      }
    }
    for (const date of Object.keys(precepteeMap)) {
      if (!monthPrefix || date.startsWith(monthPrefix)) {
        relevantDates.add(date)
      }
    }

    let matchedDays = 0
    for (const date of relevantDates) {
      if (normalizeShiftCode(preceptorMap[date]) === normalizeShiftCode(precepteeMap[date])) {
        matchedDays += 1
      }
    }

    const totalDays = relevantDates.size
    proofs.push({
      groupKey: meta.groupKey,
      preceptorId: employee.id,
      preceptorName: employee.name,
      preceptorEmployeeId: employee.employeeId,
      precepteeId: preceptee.id,
      precepteeName: preceptee.name,
      precepteeEmployeeId: preceptee.employeeId,
      matchedDays,
      totalDays,
      isFullMatch: totalDays > 0 ? matchedDays === totalDays : true,
    })
  }

  return proofs
}

export function buildDemoUnfulfilledOffItems(input: {
  employees: Employee[]
  assignments: AssignmentMap
  offRequests: ConstraintMap
  offRequestNotes: CommentMap
  offRequestResults: ScheduleOffRequestResult[]
}): DemoUnfulfilledOffItem[] {
  const items: DemoUnfulfilledOffItem[] = []

  for (const employee of input.employees) {
    const rows = buildEmployeeOffRequestRows({
      employeeId: employee.id,
      assignments: input.assignments,
      offRequests: input.offRequests,
      offRequestNotes: input.offRequestNotes,
      offRequestResults: input.offRequestResults,
    })

    for (const row of rows) {
      if (row.fulfilled) {
        continue
      }

      items.push({
        employeeId: employee.id,
        employeeCode: employee.employeeId,
        employeeName: employee.name,
        date: row.date,
        actualAssignment: row.actualAssignment,
        reason: row.reason,
      })
    }
  }

  return items.sort(
    (left, right) =>
      left.date.localeCompare(right.date) || left.employeeCode.localeCompare(right.employeeCode),
  )
}

export function findEmployeeCalendarPage(
  orderedEmployees: Array<Pick<Employee, 'id'>>,
  employeeId: string | null | undefined,
  pageSize: number,
): number {
  if (!employeeId || pageSize <= 0) {
    return 1
  }

  const index = orderedEmployees.findIndex((employee) => employee.id === employeeId)
  if (index < 0) {
    return 1
  }

  return Math.floor(index / pageSize) + 1
}
