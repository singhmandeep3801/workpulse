import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
export const cn = (...i: ClassValue[]) => twMerge(clsx(i))
export function formatDuration(s: number) {
  const t = Math.max(0, Math.floor(s))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':')
}
export const completionPercent = (completed: number, total: number) =>
  total === 0 ? 0 : Math.round((completed / total) * 100)
