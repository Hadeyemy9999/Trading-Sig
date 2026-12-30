'use server'

import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export async function signOut(): Promise<void> {
  try {
    const supabase = await createServerSupabaseClient()
    await supabase.auth.signOut()
  } catch {
    // Redirect to login even if the session is already gone or auth is unavailable.
  }
  redirect('/login')
}
