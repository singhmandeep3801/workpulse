import * as React from 'react'
import { cn } from '@/lib/utils'
const mk = <T extends HTMLElement>(tag: 'div' | 'h3', base: string, name: string) => {
  const C = React.forwardRef<T, React.HTMLAttributes<T>>(({ className, ...p }, ref) =>
    React.createElement(tag, { ref, className: cn(base, className), ...p }))
  C.displayName = name
  return C
}
export const Card = mk<HTMLDivElement>('div', 'rounded-lg border bg-card text-card-foreground shadow-sm', 'Card')
export const CardHeader = mk<HTMLDivElement>('div', 'flex flex-col space-y-1.5 p-4', 'CardHeader')
export const CardTitle = mk<HTMLHeadingElement>('h3', 'font-semibold leading-none tracking-tight', 'CardTitle')
export const CardContent = mk<HTMLDivElement>('div', 'p-4 pt-0', 'CardContent')
