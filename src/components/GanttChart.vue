<script setup lang="ts">
import { ref, computed, watch, toRefs, reactive } from 'vue'
import type { GanttTask, GanttLabels } from '../types'
import { useGanttLayout } from '../composables/useGanttLayout'

const monthRowHeight = 24
const dayRowHeight = 32
const headerHeight = monthRowHeight + dayRowHeight
const ARROW_GAP = 4

const DEFAULT_LABELS: Required<GanttLabels> = {
    taskName: 'Task Name',
    startDate: 'Start Date',
    progress: 'Progress',
    duration: 'Duration'
}

const props = withDefaults(
    defineProps<{
        tasks: GanttTask[]
        dayWidth?: number
        rowHeight?: number
        leftWidth?: number
        startDateColumnWidth?: number
        progressColumnWidth?: number
        durationColumnWidth?: number
        height?: string
        holidays?: string[]
        labels?: GanttLabels
        showPlanned?: boolean
        theme?: 'light' | 'dark' | 'auto'
    }>(),
    {
        dayWidth: 44,
        rowHeight: 40,
        leftWidth: 400,
        startDateColumnWidth: 110,
        progressColumnWidth: 90,
        durationColumnWidth: 90,
        height: 'auto',
        holidays: () => [],
        labels: () => ({}),
        showPlanned: true,
        theme: 'auto'
    }
)

const emit = defineEmits<{
    (e: 'update:tasks', tasks: GanttTask[]): void
    (e: 'update:leftWidth', width: number): void
}>()

const { dayWidth, rowHeight } = toRefs(props)

const mergedLabels = computed<Required<GanttLabels>>(() => ({
    ...DEFAULT_LABELS,
    ...props.labels
}))

const internalLeftWidth = ref(props.leftWidth)
const isResizingLeft = ref(false)
const minLeftWidth = computed(
    () => props.startDateColumnWidth + props.progressColumnWidth + props.durationColumnWidth + 60
)

const nameColumnWidth = computed(() =>
    Math.max(
        internalLeftWidth.value -
            props.startDateColumnWidth -
            props.progressColumnWidth -
            props.durationColumnWidth,
        60
    )
)

const leftCollapsed = ref(false)
const effectiveLeftWidth = computed(() => (leftCollapsed.value ? 0 : internalLeftWidth.value))

function onLeftResizeStart(e: PointerEvent) {
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)

    const startX = e.clientX
    const startWidth = internalLeftWidth.value
    isResizingLeft.value = true

    function onMove(ev: PointerEvent) {
        const deltaX = ev.clientX - startX
        internalLeftWidth.value = Math.max(startWidth + deltaX, minLeftWidth.value)
    }

    function onUp(ev: PointerEvent) {
        target.releasePointerCapture(ev.pointerId)
        target.removeEventListener('pointermove', onMove)
        target.removeEventListener('pointerup', onUp)
        isResizingLeft.value = false
        emit('update:leftWidth', internalLeftWidth.value)
    }

    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
}

const localTasks = ref<GanttTask[]>(props.tasks.map((t) => ({ ...t })))
const isDragging = ref(false)
const collapsedIds = reactive(new Set<string | number>())

const {
    days,
    totalWidth,
    barStyle,
    barRect,
    plannedBarStyle,
    diffDays,
    toDate,
    addDays,
    formatISO,
    rangeStart,
    totalDays
} = useGanttLayout(localTasks, dayWidth, rowHeight)

function emitUpdate() {
    emit(
        'update:tasks',
        localTasks.value.map((t) => ({ ...t }))
    )
}

interface VisibleRow {
    task: GanttTask
    depth: number
}

const childrenByParent = computed(() => {
    const map = new Map<string | number | undefined, GanttTask[]>()
    for (const task of localTasks.value) {
        const key = task.parentId
        if (!map.has(key)) map.set(key, [])
        map.get(key)!.push(task)
    }
    return map
})

function hasChildren(id: string | number): boolean {
    return (childrenByParent.value.get(id)?.length ?? 0) > 0
}

function toggleCollapse(id: string | number) {
    if (collapsedIds.has(id)) collapsedIds.delete(id)
    else collapsedIds.add(id)
}

const visibleRows = computed<VisibleRow[]>(() => {
    const result: VisibleRow[] = []
    function walk(parentId: string | number | undefined, depth: number) {
        for (const child of childrenByParent.value.get(parentId) ?? []) {
            result.push({ task: child, depth })
            if (hasChildren(child.id) && !collapsedIds.has(child.id)) {
                walk(child.id, depth + 1)
            }
        }
    }
    walk(undefined, 0)
    return result
})

const rowIndexById = computed(() => {
    const map = new Map<string | number, number>()
    visibleRows.value.forEach((row, index) => map.set(row.task.id, index))
    return map
})

const rowsHeight = computed(() => visibleRows.value.length * rowHeight.value)

const todayOffset = computed(() => {
    const today = toDate(new Date().toISOString())
    const offset = diffDays(rangeStart.value, today)
    if (offset < 0 || offset > totalDays.value) return null
    return offset * dayWidth.value
})

function isShadedDay(day: Date): boolean {
    const weekend = day.getDay() === 0 || day.getDay() === 6
    return weekend || props.holidays.includes(formatISO(day))
}

const shadedColumns = computed(() =>
    days.value
        .map((day, index) => ({ day, index }))
        .filter(({ day }) => isShadedDay(day))
        .map(({ index }) => ({ id: index, left: index * dayWidth.value }))
)

function onBarPointerDown(e: PointerEvent, task: GanttTask) {
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)

    const startX = e.clientX
    const originalStart = toDate(task.start)
    const originalEnd = toDate(task.end)
    isDragging.value = true

    function onMove(ev: PointerEvent) {
        const deltaX = ev.clientX - startX
        const deltaDays = Math.round(deltaX / dayWidth.value)
        task.start = formatISO(addDays(originalStart, deltaDays))
        task.end = formatISO(addDays(originalEnd, deltaDays))
    }

    function onUp(ev: PointerEvent) {
        target.releasePointerCapture(ev.pointerId)
        target.removeEventListener('pointermove', onMove)
        target.removeEventListener('pointerup', onUp)
        isDragging.value = false
        emitUpdate()
    }

    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
}

function onResizeStart(e: PointerEvent, task: GanttTask, edge: 'start' | 'end') {
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)

    const startX = e.clientX
    const originalStart = toDate(task.start)
    const originalEnd = toDate(task.end)
    isDragging.value = true

    function onMove(ev: PointerEvent) {
        const deltaX = ev.clientX - startX
        const deltaDays = Math.round(deltaX / dayWidth.value)
        if (edge === 'end') {
            const newEnd = addDays(originalEnd, deltaDays)
            task.end = formatISO(newEnd.getTime() < originalStart.getTime() ? originalStart : newEnd)
        } else {
            const newStart = addDays(originalStart, deltaDays)
            task.start = formatISO(newStart.getTime() > originalEnd.getTime() ? originalEnd : newStart)
        }
    }

    function onUp(ev: PointerEvent) {
        target.releasePointerCapture(ev.pointerId)
        target.removeEventListener('pointermove', onMove)
        target.removeEventListener('pointerup', onUp)
        isDragging.value = false
        emitUpdate()
    }

    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
}

function progressWidth(task: GanttTask): string {
    const pct = Math.min(Math.max(task.progress ?? 0, 0), 100)
    return `${pct}%`
}

function milestoneStyle(task: GanttTask) {
    const { left } = barRect(task)
    return { left: `${left + dayWidth.value / 2}px`, ...barColorStyle(task) }
}

function barColorStyle(task: GanttTask) {
    return task.color ? { backgroundColor: task.color } : {}
}

const hoveredTask = ref<GanttTask | null>(null)
const tooltipPos = ref({ top: 0, left: 0 })

function onBarHover(e: MouseEvent, task: GanttTask) {
    hoveredTask.value = task
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    tooltipPos.value = { top: rect.top - 8, left: rect.left }
}

function onBarLeave() {
    hoveredTask.value = null
}

function formatDay(day: Date): string {
    return `${day.getDate()}`
}

function formatDate(isoDate: string): string {
    const date = toDate(isoDate)
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${month}/${day}/${date.getFullYear()}`
}

function formatStartDate(task: GanttTask): string {
    return formatDate(task.start)
}

function taskDuration(task: GanttTask): number {
    return diffDays(toDate(task.start), toDate(task.end))
}

function progressPercent(task: GanttTask): number {
    return Math.min(Math.max(task.progress ?? 0, 0), 100)
}

function formatProgress(task: GanttTask): string {
    return `${progressPercent(task)}%`
}

function monthLabel(day: Date): string {
    const label = day.toLocaleDateString(undefined, { month: 'long' })
    return label.charAt(0).toUpperCase() + label.slice(1)
}

const monthGroups = computed(() => {
    const groups: { key: string; label: string; width: number }[] = []
    for (const day of days.value) {
        const key = `${day.getFullYear()}-${day.getMonth()}`
        const last = groups[groups.length - 1]
        if (last && last.key === key) {
            last.width += dayWidth.value
        } else {
            groups.push({ key, label: monthLabel(day), width: dayWidth.value })
        }
    }
    return groups
})

const leftBodyRef = ref<HTMLElement | null>(null)
const rightRef = ref<HTMLElement | null>(null)

function onRightScroll() {
    if (leftBodyRef.value && rightRef.value) {
        leftBodyRef.value.scrollTop = rightRef.value.scrollTop
    }
}

const rightHeaderStyle = computed(() => ({
    width: `${totalWidth.value}px`,
    height: `${headerHeight}px`
}))

function edgePath(x1: number, y1: number, x2: number, y2: number): string {
    if (y1 === y2) return `M ${x1},${y1} H ${x2}`
    const margin = Math.max(dayWidth.value / 3, 8)
    const midX = Math.min(x1 + margin, x2)
    return `M ${x1},${y1} H ${midX} V ${y2} H ${x2}`
}

const dependencyEdges = computed(() => {
    const edges: { id: string; d: string }[] = []

    for (const row of visibleRows.value) {
        const task = row.task
        for (const depId of task.dependsOn ?? []) {
            const predIndex = rowIndexById.value.get(depId)
            const succIndex = rowIndexById.value.get(task.id)
            if (predIndex === undefined || succIndex === undefined) continue
            const pred = localTasks.value.find((t) => t.id === depId)
            if (!pred) continue
            const predRect = barRect(pred)
            const succRect = barRect(task)
            const x1 = predRect.left + predRect.width
            const y1 = predIndex * rowHeight.value + rowHeight.value / 2
            const x2 = succRect.left - ARROW_GAP
            const y2 = succIndex * rowHeight.value + rowHeight.value / 2
            edges.push({ id: `${pred.id}->${task.id}`, d: edgePath(x1, y1, x2, y2) })
        }
    }

    return edges
})

watch(
    () => props.leftWidth,
    (next) => {
        if (!isResizingLeft.value) internalLeftWidth.value = next
    }
)

watch(
    () => props.tasks,
    (next) => {
        if (isDragging.value) return
        localTasks.value = next.map((t) => ({ ...t }))
    },
    { deep: true }
)

</script>

<template>
    <div class="vga-root" :data-vga-theme="theme" :style="{ height }">
        <div class="vga-left" :style="{ width: `${effectiveLeftWidth}px` }">
            <div class="vga-left-header" :style="{ height: `${headerHeight}px` }">
                <div class="vga-left-col vga-col-name" :style="{ width: `${nameColumnWidth}px` }">
                    {{ mergedLabels.taskName }}
                </div>
                <div class="vga-left-col vga-col-date" :style="{ width: `${startDateColumnWidth}px` }">
                    {{ mergedLabels.startDate }}
                </div>
                <div class="vga-left-col vga-col-progress" :style="{ width: `${progressColumnWidth}px` }">
                    {{ mergedLabels.progress }}
                </div>
                <div class="vga-left-col vga-col-duration" :style="{ width: `${durationColumnWidth}px` }">
                    {{ mergedLabels.duration }}
                </div>
            </div>
            <div ref="leftBodyRef" class="vga-left-body">
                <div
                    v-for="row in visibleRows"
                    :key="row.task.id"
                    class="vga-left-row"
                    :style="{ height: `${rowHeight}px` }"
                >
                    <div
                        class="vga-left-col vga-col-name"
                        :style="{ width: `${nameColumnWidth}px`, paddingLeft: `${8 + row.depth * 16}px` }"
                    >
                        <span
                            v-if="hasChildren(row.task.id)"
                            class="vga-toggle"
                            @click="toggleCollapse(row.task.id)"
                            >{{ collapsedIds.has(row.task.id) ? '▶' : '▼' }}</span
                        >
                        <span v-else class="vga-toggle-spacer" />
                        <span class="vga-name-text">{{ row.task.name }}</span>
                    </div>
                    <div class="vga-left-col vga-col-date" :style="{ width: `${startDateColumnWidth}px` }">
                        {{ formatStartDate(row.task) }}
                    </div>
                    <div class="vga-left-col vga-col-progress" :style="{ width: `${progressColumnWidth}px` }">
                        <div class="vga-progress-fill" :style="{ width: `${progressPercent(row.task)}%` }" />
                        <span class="vga-progress-text">{{ formatProgress(row.task) }}</span>
                    </div>
                    <div class="vga-left-col vga-col-duration" :style="{ width: `${durationColumnWidth}px` }">
                        {{ taskDuration(row.task) }}
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="!leftCollapsed"
            class="vga-resize-left"
            :style="{ left: `${effectiveLeftWidth}px` }"
            @pointerdown="onLeftResizeStart"
        />

        <button
            type="button"
            class="vga-collapse-toggle"
            :style="{ left: `${effectiveLeftWidth}px` }"
            :aria-label="leftCollapsed ? 'Expand task list' : 'Collapse task list'"
            @click="leftCollapsed = !leftCollapsed"
        >
            {{ leftCollapsed ? '›' : '‹' }}
        </button>

        <div ref="rightRef" class="vga-right" @scroll="onRightScroll">
            <div class="vga-right-header" :style="rightHeaderStyle">
                <div class="vga-month-row" :style="{ height: `${monthRowHeight}px` }">
                    <div
                        v-for="group in monthGroups"
                        :key="group.key"
                        class="vga-month-cell"
                        :style="{ width: `${group.width}px` }"
                    >
                        {{ group.label }}
                    </div>
                </div>
                <div class="vga-day-row" :style="{ height: `${dayRowHeight}px` }">
                    <div
                        v-for="day in days"
                        :key="day.toISOString()"
                        class="vga-day-cell"
                        :class="{ 'vga-day-cell--shaded': isShadedDay(day) }"
                        :style="{ width: `${dayWidth}px` }"
                    >
                        {{ formatDay(day) }}
                    </div>
                </div>
            </div>
            <div class="vga-rows" :style="{ width: `${totalWidth}px`, height: `${rowsHeight}px` }">
                <div
                    v-for="col in shadedColumns"
                    :key="`shade-${col.id}`"
                    class="vga-weekend"
                    :style="{ left: `${col.left}px`, width: `${dayWidth}px`, height: `${rowsHeight}px` }"
                />
                <div
                    v-if="todayOffset !== null"
                    class="vga-today-line"
                    :style="{ left: `${todayOffset}px`, height: `${rowsHeight}px` }"
                />
                <svg class="vga-edges" :width="totalWidth" :height="rowsHeight">
                    <defs>
                        <marker
                            id="vga-arrow"
                            viewBox="0 0 10 10"
                            refX="10"
                            refY="5"
                            markerWidth="7"
                            markerHeight="7"
                            orient="auto-start-reverse"
                        >
                            <path d="M0,0 L10,5 L0,10 z" fill="var(--vga-edge)" />
                        </marker>
                    </defs>
                    <path
                        v-for="edge in dependencyEdges"
                        :key="edge.id"
                        :d="edge.d"
                        class="vga-edge-path"
                        marker-end="url(#vga-arrow)"
                    />
                </svg>
                <div
                    v-for="row in visibleRows"
                    :key="row.task.id"
                    class="vga-row"
                    :style="{ height: `${rowHeight}px` }"
                >
                    <div
                        v-if="showPlanned && plannedBarStyle(row.task)"
                        class="vga-bar-planned"
                        :style="plannedBarStyle(row.task)!"
                    />
                    <div
                        v-if="row.task.milestone"
                        class="vga-milestone"
                        :style="milestoneStyle(row.task)"
                        @pointerdown="onBarPointerDown($event, row.task)"
                        @mouseenter="onBarHover($event, row.task)"
                        @mouseleave="onBarLeave"
                    />
                    <div
                        v-else
                        class="vga-bar"
                        :style="[barStyle(row.task), barColorStyle(row.task)]"
                        @pointerdown="onBarPointerDown($event, row.task)"
                        @mouseenter="onBarHover($event, row.task)"
                        @mouseleave="onBarLeave"
                    >
                        <div class="vga-bar-progress" :style="{ width: progressWidth(row.task) }" />
                        <span class="vga-bar-label">{{ row.task.name }}</span>
                        <div
                            class="vga-resize-handle vga-resize-handle--left"
                            @pointerdown.stop="onResizeStart($event, row.task, 'start')"
                        />
                        <div
                            class="vga-resize-handle vga-resize-handle--right"
                            @pointerdown.stop="onResizeStart($event, row.task, 'end')"
                        />
                    </div>
                </div>
            </div>
        </div>

        <div v-if="hoveredTask" class="vga-tooltip" :style="{ top: `${tooltipPos.top}px`, left: `${tooltipPos.left}px` }">
            <strong>{{ hoveredTask.name }}</strong>
            <div>Actual: {{ formatDate(hoveredTask.start) }} → {{ formatDate(hoveredTask.end) }}</div>
            <div
                v-if="showPlanned && hoveredTask.plannedStart && hoveredTask.plannedEnd"
                class="vga-tooltip-planned"
            >
                Planned: {{ formatDate(hoveredTask.plannedStart) }} → {{ formatDate(hoveredTask.plannedEnd) }}
            </div>
        </div>
    </div>
</template>

<style scoped>
.vga-root {
    --vga-bg: #ffffff;
    --vga-border: #d0d5dd;
    --vga-text: #1d2939;
    --vga-muted-text: #475467;
    --vga-muted-text-2: #667085;
    --vga-header-bg: #f9fafb;
    --vga-row-border: #eaecf0;
    --vga-shade-bg: #f2f4f7;
    --vga-accent: #7f56d9;
    --vga-accent-soft: rgba(127, 86, 217, 0.2);
    --vga-progress-overlay: rgba(0, 0, 0, 0.22);
    --vga-edge: #98a2b3;
    --vga-milestone: #f79009;
    --vga-today: #f04438;
    --vga-planned-stripe-1: #d0d5dd;
    --vga-planned-stripe-2: #e4e7ec;
    --vga-planned-border: #98a2b3;
    --vga-tooltip-bg: #101828;
    --vga-tooltip-text: #ffffff;
    --vga-tooltip-muted: #d0d5dd;
    --vga-btn-bg: #ffffff;
    --vga-btn-hover-bg: #f2f4f7;

    display: flex;
    border: 1px solid var(--vga-border);
    font-family: system-ui, sans-serif;
    font-size: 13px;
    color: var(--vga-text);
    background: var(--vga-bg);
    overflow: hidden;
    position: relative;
}

@media (prefers-color-scheme: dark) {
    .vga-root:not([data-vga-theme='light']) {
        --vga-bg: #0d1117;
        --vga-border: #30363d;
        --vga-text: #e6edf3;
        --vga-muted-text: #9aa4b2;
        --vga-muted-text-2: #8b949e;
        --vga-header-bg: #161b22;
        --vga-row-border: #21262d;
        --vga-shade-bg: #1c2128;
        --vga-accent: #9b8afb;
        --vga-accent-soft: rgba(155, 138, 251, 0.28);
        --vga-progress-overlay: rgba(0, 0, 0, 0.35);
        --vga-edge: #6e7681;
        --vga-today: #ff6a5c;
        --vga-planned-stripe-1: #30363d;
        --vga-planned-stripe-2: #3d444d;
        --vga-planned-border: #6e7681;
        --vga-tooltip-bg: #1c2128;
        --vga-tooltip-text: #e6edf3;
        --vga-tooltip-muted: #8b949e;
        --vga-btn-bg: #161b22;
        --vga-btn-hover-bg: #21262d;
    }
}

.vga-root[data-vga-theme='dark'] {
    --vga-bg: #0d1117;
    --vga-border: #30363d;
    --vga-text: #e6edf3;
    --vga-muted-text: #9aa4b2;
    --vga-muted-text-2: #8b949e;
    --vga-header-bg: #161b22;
    --vga-row-border: #21262d;
    --vga-shade-bg: #1c2128;
    --vga-accent: #9b8afb;
    --vga-accent-soft: rgba(155, 138, 251, 0.28);
    --vga-progress-overlay: rgba(0, 0, 0, 0.35);
    --vga-edge: #6e7681;
    --vga-today: #ff6a5c;
    --vga-planned-stripe-1: #30363d;
    --vga-planned-stripe-2: #3d444d;
    --vga-planned-border: #6e7681;
    --vga-tooltip-bg: #1c2128;
    --vga-tooltip-text: #e6edf3;
    --vga-tooltip-muted: #8b949e;
    --vga-btn-bg: #161b22;
    --vga-btn-hover-bg: #21262d;
}

.vga-left {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--vga-border);
    overflow: hidden;
    transition: width 0.15s ease;
}

.vga-left-header {
    display: flex;
    align-items: stretch;
    font-weight: 600;
    background: var(--vga-header-bg);
    border-bottom: 1px solid var(--vga-border);
    flex-shrink: 0;
}

.vga-left-body {
    overflow-y: hidden;
    flex: 1;
}

.vga-left-row {
    box-sizing: border-box;
    display: flex;
    align-items: stretch;
    border-bottom: 1px solid var(--vga-row-border);
    white-space: nowrap;
}

.vga-left-col {
    box-sizing: border-box;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 8px;
    overflow: hidden;
}

.vga-col-name {
    overflow: hidden;
}

.vga-name-text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
}

.vga-col-date,
.vga-col-progress,
.vga-col-duration {
    justify-content: center;
    border-left: 1px solid var(--vga-row-border);
    color: var(--vga-muted-text);
}

.vga-col-progress {
    position: relative;
}

.vga-progress-fill {
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 3px;
    right: 3px;
    background: var(--vga-accent-soft);
    border-radius: 3px;
    pointer-events: none;
    transition: width 0.15s ease;
}

.vga-progress-text {
    position: relative;
    z-index: 1;
}

.vga-toggle {
    display: inline-flex;
    width: 12px;
    flex-shrink: 0;
    cursor: pointer;
    font-size: 9px;
    color: var(--vga-muted-text-2);
    user-select: none;
}

.vga-toggle-spacer {
    display: inline-flex;
    width: 12px;
    flex-shrink: 0;
}

.vga-resize-left {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 6px;
    transform: translateX(-50%);
    z-index: 3;
    cursor: col-resize;
    touch-action: none;
}

.vga-resize-left:hover {
    background: var(--vga-accent-soft);
}

.vga-collapse-toggle {
    position: absolute;
    top: 8px;
    transform: translateX(-50%);
    z-index: 4;
    width: 18px;
    height: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 1px solid var(--vga-border);
    border-radius: 50%;
    background: var(--vga-btn-bg);
    color: var(--vga-muted-text);
    font-size: 11px;
    line-height: 1;
    cursor: pointer;
}

.vga-collapse-toggle:hover {
    background: var(--vga-btn-hover-bg);
}

.vga-right {
    flex: 1;
    overflow: auto;
    position: relative;
}

.vga-right-header {
    position: sticky;
    top: 0;
    z-index: 3;
    display: flex;
    flex-direction: column;
    background: var(--vga-header-bg);
    border-bottom: 1px solid var(--vga-border);
}

.vga-month-row {
    display: flex;
    border-bottom: 1px solid var(--vga-row-border);
}

.vga-month-cell {
    box-sizing: border-box;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    padding-left: 8px;
    font-weight: 600;
    color: var(--vga-text);
    border-right: 1px solid var(--vga-row-border);
}

.vga-day-row {
    display: flex;
}

.vga-day-cell {
    box-sizing: border-box;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-right: 1px solid var(--vga-row-border);
    color: var(--vga-muted-text-2);
}

.vga-day-cell--shaded {
    background: var(--vga-shade-bg);
}

.vga-rows {
    position: relative;
}

.vga-row {
    box-sizing: border-box;
    position: relative;
    border-bottom: 1px solid var(--vga-row-border);
}

.vga-weekend {
    position: absolute;
    top: 0;
    background: var(--vga-header-bg);
    pointer-events: none;
}

.vga-today-line {
    position: absolute;
    top: 0;
    width: 2px;
    background: var(--vga-today);
    pointer-events: none;
    z-index: 1;
}

.vga-edges {
    position: absolute;
    top: 0;
    left: 0;
    pointer-events: none;
}

.vga-edge-path {
    fill: none;
    stroke: var(--vga-edge);
    stroke-width: 1.5;
}

.vga-bar-planned {
    position: absolute;
    bottom: 4px;
    height: 5px;
    border-radius: 3px;
    background: repeating-linear-gradient(
        45deg,
        var(--vga-planned-stripe-1),
        var(--vga-planned-stripe-1) 4px,
        var(--vga-planned-stripe-2) 4px,
        var(--vga-planned-stripe-2) 8px
    );
    border: 1px solid var(--vga-planned-border);
    box-sizing: border-box;
    pointer-events: none;
}

.vga-bar {
    position: absolute;
    top: 4px;
    bottom: 12px;
    display: flex;
    align-items: center;
    padding: 0 8px;
    background: var(--vga-accent);
    color: #fff;
    border-radius: 4px;
    cursor: grab;
    white-space: nowrap;
    overflow: hidden;
    user-select: none;
    touch-action: none;
}

.vga-bar:active {
    cursor: grabbing;
}

.vga-bar-progress {
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    background: var(--vga-progress-overlay);
    pointer-events: none;
}

.vga-bar-label {
    position: relative;
    z-index: 1;
}

.vga-resize-handle {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 6px;
    cursor: ew-resize;
    touch-action: none;
}

.vga-resize-handle--left {
    left: 0;
}

.vga-resize-handle--right {
    right: 0;
}

.vga-milestone {
    position: absolute;
    top: 50%;
    width: 14px;
    height: 14px;
    background: var(--vga-milestone);
    transform: translate(-50%, -50%) rotate(45deg);
    cursor: grab;
    touch-action: none;
}

.vga-milestone:active {
    cursor: grabbing;
}

.vga-tooltip {
    position: fixed;
    transform: translateY(-100%);
    background: var(--vga-tooltip-bg);
    color: var(--vga-tooltip-text);
    padding: 6px 10px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 1.4;
    pointer-events: none;
    white-space: nowrap;
    z-index: 10;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

.vga-tooltip-planned {
    color: var(--vga-tooltip-muted);
}
</style>
