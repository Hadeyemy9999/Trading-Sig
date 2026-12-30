import type { ComponentPropsWithRef } from 'react'

type FormMessageProps = ComponentPropsWithRef<'div'> & {
  tone?: 'error' | 'status'
}

export function FormMessage({ tone = 'status', className = '', children, ...props }: FormMessageProps) {
  if (!children) return null

  return (
    <div
      {...props}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={className}
    >
      {children}
    </div>
  )
}
