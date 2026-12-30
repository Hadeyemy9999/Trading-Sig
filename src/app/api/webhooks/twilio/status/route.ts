import { NextResponse, type NextRequest } from 'next/server'
import twilio from 'twilio'
import { allowedCurrentStatuses, mapTwilioStatus } from '@/features/alerts/twilio-status'
import { getWebEnv } from '@/lib/env'

async function adminClient() {
  const { createAdminSupabaseClient } = await import('@/lib/supabase/admin')
  return createAdminSupabaseClient()
}

export async function POST(request: NextRequest) {
  let env
  try {
    env = getWebEnv()
  } catch {
    return new NextResponse(null, { status: 503 })
  }
  if (!env.twilio) {
    return new NextResponse(null, { status: 503 })
  }

  let params: Record<string, string>
  try {
    const form = await request.formData()
    params = {}
    for (const [key, value] of form.entries()) {
      if (typeof value === 'string') params[key] = value
    }
  } catch {
    return new NextResponse(null, { status: 400 })
  }

  const signature = request.headers.get('x-twilio-signature')
  const callbackUrl = new URL('/api/webhooks/twilio/status', env.appUrl).toString()
  let signatureValid = false
  if (signature) {
    try {
      signatureValid = twilio.validateRequest(env.twilio.authToken, signature, callbackUrl, params)
    } catch {
      signatureValid = false
    }
  }
  if (!signatureValid) {
    return new NextResponse(null, { status: 403 })
  }

  const messageSid = params.MessageSid?.trim() ?? ''
  const messageStatus = params.MessageStatus?.trim() ?? ''
  if (!messageSid || !messageStatus) {
    return new NextResponse(null, { status: 400 })
  }

  try {
    const admin = await adminClient()
    const eventId = `${messageSid}:${messageStatus}`
    const { data: eventRows, error: eventError } = await admin
      .from('webhook_events')
      .upsert(
        { provider: 'twilio', event_id: eventId },
        { onConflict: 'provider,event_id', ignoreDuplicates: true },
      )
      .select('event_id')
    if (eventError) return new NextResponse(null, { status: 500 })

    if ((eventRows?.length ?? 0) === 0) {
      return new NextResponse(null, { status: 204 })
    }

    const target = mapTwilioStatus(messageStatus)
    if (target === 'ignore') {
      return new NextResponse(null, { status: 204 })
    }

    const now = new Date().toISOString()
    const update =
      target === 'failed'
        ? {
            status: target,
            updated_at: now,
            last_error: `twilio:${params.ErrorCode?.trim() || 'unknown'}`,
          }
        : { status: target, updated_at: now }

    const { error: updateError } = await admin
      .from('deliveries')
      .update(update)
      .eq('provider_message_id', messageSid)
      .in('status', allowedCurrentStatuses(target))
    if (updateError) return new NextResponse(null, { status: 500 })

    return new NextResponse(null, { status: 204 })
  } catch {
    return new NextResponse(null, { status: 503 })
  }
}
