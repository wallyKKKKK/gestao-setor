import type { ProcessedTask } from './types';

export function getTaskCardTone(task: ProcessedTask, today: string) {
  if (!task.isDoneToday && task.lastOcc === today && task.previousIncompleteOccurrence) return 'previous';
  if (task.isDoneToday) return 'done';
  if (task.workflow_status === 'em_andamento') return 'progress';
  if (task.lastOcc < today && task.lastOcc !== '1970-01-01') return 'late';
  if (task.schedule_override_type === 'advanced') return 'advanced';
  if (task.schedule_override_type === 'postponed') return 'postponed';
  return 'default';
}

export type TaskCardTone = ReturnType<typeof getTaskCardTone>;

export const taskCardSurfaceClass = 'task-card-surface border-2';
export const taskCompletedBackgroundClass = 'task-card-progress task-tone-done';

export const taskCardToneClasses: Record<TaskCardTone, string> = {
  previous: 'task-tone-previous',
  done: 'task-tone-done',
  progress: 'task-in-progress task-tone-progress',
  late: 'task-tone-late',
  advanced: 'task-tone-advanced',
  postponed: 'task-tone-postponed',
  default: 'task-tone-default',
};
