export interface GanttTask {
    id: string | number
    name: string
    start: string
    end: string
    dependsOn?: (string | number)[]
    parentId?: string | number
    progress?: number
    milestone?: boolean
    plannedStart?: string
    plannedEnd?: string
    color?: string
}

export interface GanttOptions {
    dayWidth?: number
    rowHeight?: number
}

export interface GanttLabels {
    taskName?: string
    startDate?: string
    progress?: string
    duration?: string
}
