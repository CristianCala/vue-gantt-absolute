import { computed, type Ref } from 'vue'
import type { GanttTask } from '../types'

const MS_PER_DAY = 1000 * 60 * 60 * 24

function toDate(value: string): Date {
    const d = new Date(value)
    d.setHours(0, 0, 0, 0)
    return d
}

function diffDays(a: Date, b: Date): number {
    return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY)
}

export function useGanttLayout(
    tasks: Ref<GanttTask[]>,
    dayWidth: Ref<number>,
    rowHeight: Ref<number>
) {
    const rangeStart = computed(() => {
        if (tasks.value.length === 0) return toDate(new Date().toISOString())
        const starts = tasks.value.flatMap((t) => [
            toDate(t.start).getTime(),
            ...(t.plannedStart ? [toDate(t.plannedStart).getTime()] : [])
        ])
        return new Date(Math.min(...starts))
    })

    const rangeEnd = computed(() => {
        if (tasks.value.length === 0) return toDate(new Date().toISOString())
        const ends = tasks.value.flatMap((t) => [
            toDate(t.end).getTime(),
            ...(t.plannedEnd ? [toDate(t.plannedEnd).getTime()] : [])
        ])
        return new Date(Math.max(...ends))
    })

    const totalDays = computed(() => Math.max(diffDays(rangeStart.value, rangeEnd.value) + 1, 1))

    const days = computed(() => {
        const list: Date[] = []
        for (let i = 0; i < totalDays.value; i++) {
            list.push(new Date(rangeStart.value.getTime() + i * MS_PER_DAY))
        }
        return list
    })

    const totalWidth = computed(() => totalDays.value * dayWidth.value)

    function barRect(task: GanttTask) {
        const start = toDate(task.start)
        const end = toDate(task.end)
        const offset = diffDays(rangeStart.value, start)
        const duration = diffDays(start, end) + 1
        return {
            left: offset * dayWidth.value,
            width: duration * dayWidth.value
        }
    }

    function barStyle(task: GanttTask) {
        const { left, width } = barRect(task)
        return {
            left: `${left}px`,
            width: `${width}px`
        }
    }

    function plannedBarRect(task: GanttTask) {
        if (!task.plannedStart || !task.plannedEnd) return null
        const start = toDate(task.plannedStart)
        const end = toDate(task.plannedEnd)
        const offset = diffDays(rangeStart.value, start)
        const duration = diffDays(start, end) + 1
        return {
            left: offset * dayWidth.value,
            width: duration * dayWidth.value
        }
    }

    function plannedBarStyle(task: GanttTask) {
        const rect = plannedBarRect(task)
        if (!rect) return null
        return {
            left: `${rect.left}px`,
            width: `${rect.width}px`
        }
    }

    function offsetToDate(offsetDays: number): Date {
        return new Date(rangeStart.value.getTime() + offsetDays * MS_PER_DAY)
    }

    function addDays(date: Date, days: number): Date {
        return new Date(date.getTime() + days * MS_PER_DAY)
    }

    function formatISO(date: Date): string {
        return date.toISOString().slice(0, 10)
    }

    return {
        rangeStart,
        rangeEnd,
        totalDays,
        days,
        totalWidth,
        barStyle,
        barRect,
        plannedBarStyle,
        plannedBarRect,
        diffDays,
        toDate,
        offsetToDate,
        addDays,
        formatISO,
        rowHeight
    }
}
