'use client'

import { useRouter } from 'next/navigation'

export function useRefresh(): () => void {
  const router = useRouter()
  return () => {
    router.refresh()
  }
}
