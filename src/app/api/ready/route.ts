import { NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = createAdminSupabaseClient()
    const { error } = await supabase.from('profiles').select('id').limit(1)
    if (error) {
      return NextResponse.json({ status: 'unavailable' }, { status: 503 })
    }
    return NextResponse.json({ status: 'ready' })
  } catch {
    return NextResponse.json({ status: 'unavailable' }, { status: 503 })
  }
}
