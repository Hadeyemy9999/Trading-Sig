import type { Metadata } from 'next'
import { SmsPanel } from '@/components/sms-panel'
import { TelegramPanel } from '@/components/telegram-panel'
import {
  createTelegramLink,
  disconnectTelegram,
  sendSmsCode,
  setChannelEnabled,
  verifySmsCode,
} from '@/features/alerts/actions'
import { getAlertSettings } from '@/features/alerts/queries'
import { requireUser } from '@/lib/auth'
import { getWebEnv } from '@/lib/env'

export const metadata: Metadata = { title: 'Alerts' }
export const dynamic = 'force-dynamic'

export default async function AlertsPage() {
  const user = await requireUser()
  const [settings, env] = await Promise.all([getAlertSettings(user.id), Promise.resolve(getWebEnv())])

  return (
    <div>
      <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] min-[900px]:text-[34px] min-[900px]:leading-[1.1]">
        Alerts
      </h1>

      <div className="mt-8 rounded-[4px] border border-line bg-surface">
        <TelegramPanel
          settings={settings.telegram}
          botUsername={env.telegramBotUsername}
          actions={{
            createLink: createTelegramLink,
            disconnect: disconnectTelegram,
            setEnabled: setChannelEnabled,
          }}
        />
        <SmsPanel
          settings={settings.sms}
          available={settings.smsAvailable}
          actions={{
            sendCode: sendSmsCode,
            verifyCode: verifySmsCode,
            setEnabled: setChannelEnabled,
          }}
        />
      </div>
    </div>
  )
}
