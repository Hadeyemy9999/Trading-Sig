import { formatUtc } from '@/lib/format'

export function formatBarClose(barOpenTime: Date): string {
  return formatUtc(new Date(barOpenTime.getTime() + 3_600_000), 'datetime')
}
