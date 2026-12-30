import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SmsPanel } from '@/components/sms-panel'
import { TelegramPanel } from '@/components/telegram-panel'
import type {
  SetChannelEnabledInput,
  SmsPanelActions,
  TelegramPanelActions,
} from '@/features/alerts/action-types'

const { refreshMock } = vi.hoisted(() => ({ refreshMock: vi.fn() }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: refreshMock }),
}))

afterEach(cleanup)

beforeEach(() => {
  refreshMock.mockReset()
})

function makeTelegramActions(overrides: Partial<TelegramPanelActions> = {}): TelegramPanelActions {
  return {
    createLink: vi.fn(async () => ({
      ok: true as const,
      data: { url: 'https://t.me/BellwetherBot?start=t' },
    })),
    disconnect: vi.fn(async () => ({ ok: true as const, data: { disconnected: true as const } })),
    setEnabled: vi.fn(async (input: SetChannelEnabledInput) => ({ ok: true as const, data: input })),
    ...overrides,
  }
}

function makeSmsActions(overrides: Partial<SmsPanelActions> = {}): SmsPanelActions {
  return {
    sendCode: vi.fn(async () => ({ ok: true as const, data: { last4: '0123' } })),
    verifyCode: vi.fn(async () => ({ ok: true as const, data: { last4: '0123' } })),
    setEnabled: vi.fn(async (input: SetChannelEnabledInput) => ({ ok: true as const, data: input })),
    ...overrides,
  }
}

function renderTelegram(
  settings: { connected: boolean; enabled: boolean; username: string | null },
  actions: TelegramPanelActions,
  navigate = vi.fn(),
) {
  return render(
    <TelegramPanel
      settings={settings}
      botUsername="BellwetherBot"
      actions={actions}
      navigate={navigate}
    />,
  )
}

describe('TelegramPanel', () => {
  it('shows Not Connected and opens the Telegram link after Connect', async () => {
    const actions = makeTelegramActions()
    const navigate = vi.fn()
    renderTelegram({ connected: false, enabled: false, username: null }, actions, navigate)

    expect(screen.getByText('Not Connected')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Turn Telegram Alerts/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Disconnect Telegram' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Connect Telegram' }))

    expect(
      await screen.findByText('Press Start in Telegram, then return and refresh this page.'),
    ).toBeInTheDocument()
    expect(actions.createLink).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('https://t.me/BellwetherBot?start=t')
  })

  it('confirms disconnect inline, lets Cancel keep the buttons, and calls disconnect once', async () => {
    const actions = makeTelegramActions()
    renderTelegram({ connected: true, enabled: true, username: 'trader' }, actions)

    expect(screen.getByText('Connected')).toBeInTheDocument()
    expect(screen.getByText('@BellwetherBot')).toBeInTheDocument()
    expect(screen.getByText('Linked chat: @trader')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Turn Telegram Alerts Off' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect Telegram' }))
    expect(
      screen.getByText('Disconnect Telegram? Alerts stop until you connect again.'),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      screen.queryByText('Disconnect Telegram? Alerts stop until you connect again.'),
    ).not.toBeInTheDocument()
    expect(actions.disconnect).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Disconnect Telegram' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect Telegram' }))
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))

    await waitFor(() => expect(actions.disconnect).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1))
  })

  it('keeps the old Telegram status and shows the returned error in a live region', async () => {
    const actions = makeTelegramActions({
      setEnabled: vi.fn(async () => ({
        ok: false as const,
        error: { code: 'channel_not_ready', message: 'Connect Telegram first, then turn alerts on.' },
      })),
    })
    renderTelegram({ connected: true, enabled: true, username: null }, actions)

    fireEvent.click(screen.getByRole('button', { name: 'Turn Telegram Alerts Off' }))

    const message = await screen.findByText('Connect Telegram first, then turn alerts on.')
    expect(screen.getByText('Connected')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Turn Telegram Alerts Off' }),
    ).toBeInTheDocument()
    expect(message.closest('[aria-live="polite"]')).not.toBeNull()
    expect(refreshMock).not.toHaveBeenCalled()
  })
})

describe('SmsPanel', () => {
  it('shows Not Available and renders no phone or code inputs when SMS is unavailable', () => {
    render(
      <SmsPanel
        settings={{ verified: false, last4: null, enabled: false }}
        available={false}
        actions={makeSmsActions()}
      />,
    )

    expect(screen.getByText('Not Available')).toBeInTheDocument()
    expect(screen.getByText('SMS is not set up yet. Use Telegram for now.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Phone Number')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('6-Digit Code')).not.toBeInTheDocument()
  })

  it('sends a code and then shows the code input and Verify Phone button', async () => {
    const actions = makeSmsActions()
    render(
      <SmsPanel
        settings={{ verified: false, last4: null, enabled: false }}
        available={true}
        actions={actions}
      />,
    )

    const phone = screen.getByLabelText('Phone Number')
    fireEvent.change(phone, { target: { value: '+14155550123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send Code' }))

    await waitFor(() => expect(actions.sendCode).toHaveBeenCalledWith({ phone: '+14155550123' }))
    expect(
      await screen.findByText('Code sent to the number ending in 0123. It expires in 10 minutes.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('6-Digit Code')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Verify Phone' })).toBeInTheDocument()
  })

  it('shows the verified phone, Turn SMS Alerts Off, and Change Number', async () => {
    render(
      <SmsPanel
        settings={{ verified: true, last4: '0123', enabled: true }}
        available={true}
        actions={makeSmsActions()}
      />,
    )

    expect(screen.getByText('Phone ending in 0123')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turn SMS Alerts Off' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change Number' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Phone Number')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Change Number' }))

    expect(await screen.findByLabelText('Phone Number')).toBeInTheDocument()
    expect(screen.getByText('Phone ending in 0123')).toBeInTheDocument()
  })

  it('shows a failed verification in a live region and returns focus to the code input', async () => {
    const actions = makeSmsActions({
      verifyCode: vi.fn(async () => ({
        ok: false as const,
        error: { code: 'invalid_code', message: 'That code does not match. Check it and try again.' },
      })),
    })
    render(
      <SmsPanel
        settings={{ verified: false, last4: null, enabled: false }}
        available={true}
        actions={actions}
      />,
    )

    fireEvent.change(screen.getByLabelText('Phone Number'), {
      target: { value: '+14155550123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send Code' }))

    const codeInput = await screen.findByLabelText('6-Digit Code')
    fireEvent.change(codeInput, { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify Phone' }))

    const message = await screen.findByText('That code does not match. Check it and try again.')
    expect(message.closest('[aria-live="polite"]')).not.toBeNull()
    expect(actions.verifyCode).toHaveBeenCalledWith({ code: '000000' })
    await waitFor(() => expect(screen.getByLabelText('6-Digit Code')).toHaveFocus())
    expect(screen.getByLabelText('6-Digit Code')).toHaveAttribute('aria-describedby', 'sms-feedback')
  })

  it('returns to the Send Code form when the code has expired', async () => {
    const actions = makeSmsActions({
      verifyCode: vi.fn(async () => ({
        ok: false as const,
        error: { code: 'expired_code', message: 'That code has expired. Send a new code.' },
      })),
    })
    render(
      <SmsPanel
        settings={{ verified: false, last4: null, enabled: false }}
        available={true}
        actions={actions}
      />,
    )

    fireEvent.change(screen.getByLabelText('Phone Number'), {
      target: { value: '+14155550123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send Code' }))
    await screen.findByLabelText('6-Digit Code')
    fireEvent.change(screen.getByLabelText('6-Digit Code'), { target: { value: '111111' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify Phone' }))

    expect(await screen.findByText('That code has expired. Send a new code.')).toBeInTheDocument()
    expect(screen.queryByLabelText('6-Digit Code')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send Code' })).toBeInTheDocument()
  })

  it('keeps the old SMS status when toggling fails', async () => {
    const actions = makeSmsActions({
      setEnabled: vi.fn(async () => ({
        ok: false as const,
        error: { code: 'channel_not_ready', message: 'Verify your phone first, then turn SMS alerts on.' },
      })),
    })
    render(
      <SmsPanel
        settings={{ verified: true, last4: '0123', enabled: false }}
        available={true}
        actions={actions}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Turn SMS Alerts On' }))

    const message = await screen.findByText('Verify your phone first, then turn SMS alerts on.')
    expect(screen.getByText('Phone ending in 0123')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turn SMS Alerts On' })).toBeInTheDocument()
    expect(message.closest('[aria-live="polite"]')).not.toBeNull()
  })
})
