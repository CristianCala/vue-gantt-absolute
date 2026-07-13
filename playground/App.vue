<script setup lang="ts">
import { ref } from 'vue'
import { GanttChart, type GanttTask } from 'vue-gantt-absolute'

const tasks = ref<GanttTask[]>([
    {
        id: 1,
        name: 'Investigación',
        start: '2026-07-01',
        end: '2026-07-04',
        plannedStart: '2026-07-01',
        plannedEnd: '2026-07-04',
        progress: 100
    },
    {
        id: 2,
        name: 'Diseño',
        start: '2026-07-03',
        end: '2026-07-08',
        plannedStart: '2026-07-05',
        plannedEnd: '2026-07-08',
        dependsOn: [1],
        progress: 60
    },
    {
        id: 3,
        name: 'Desarrollo MVP',
        start: '2026-07-07',
        end: '2026-07-18',
        plannedStart: '2026-07-09',
        plannedEnd: '2026-07-16',
        dependsOn: [2],
        progress: 30,
        color: '#16a34a'
    },
    {
        id: 31,
        name: 'Backend',
        start: '2026-07-07',
        end: '2026-07-14',
        parentId: 3,
        progress: 40,
        color: '#16a34a'
    },
    {
        id: 32,
        name: 'Frontend',
        start: '2026-07-10',
        end: '2026-07-18',
        parentId: 3,
        progress: 20,
        color: '#16a34a'
    },
    { id: 4, name: 'Pruebas', start: '2026-07-16', end: '2026-07-21', dependsOn: [3], progress: 0 },
    {
        id: 5,
        name: 'Lanzamiento',
        start: '2026-07-22',
        end: '2026-07-22',
        dependsOn: [4],
        milestone: true,
        color: '#dc2626'
    }
])

const holidays = ['2026-07-20']
const showPlanned = ref(true)
const theme = ref<'light' | 'dark' | 'auto'>('auto')

function onUpdateTasks(next: GanttTask[]) {
    tasks.value = next
}
</script>

<template>
    <main style="padding: 24px; font-family: system-ui, sans-serif">
        <h1>vue-gantt-absolute · playground</h1>
        <label style="display: block; margin-bottom: 12px">
            <input v-model="showPlanned" type="checkbox" />
            Show planned (baseline)
        </label>
        <label style="display: block; margin-bottom: 12px">
            Theme:
            <select v-model="theme">
                <option value="auto">Auto (system)</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
            </select>
        </label>
        <GanttChart
            :tasks="tasks"
            :holidays="holidays"
            :show-planned="showPlanned"
            :theme="theme"
            @update:tasks="onUpdateTasks"
        />
        <h2>
        Task Data
        </h2>
        <pre>{{ JSON.stringify(tasks, null, 2) }}</pre>
    </main>
</template>
