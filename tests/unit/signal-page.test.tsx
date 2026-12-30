import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { SignalPageNav } from '@/components/signal-page-nav'

afterEach(cleanup)

describe('SignalPageNav', () => {
  it('renders a real older-signals link with the cursor', () => {
    render(<SignalPageNav nextCursor={41} invalidCursor={false} />)

    const link = screen.getByRole('link', { name: 'Older Signals' })
    expect(link).toHaveAttribute('href', '/signals?cursor=41')
  })

  it('says when the first signal has been reached and renders no link', () => {
    render(<SignalPageNav nextCursor={null} invalidCursor={false} />)

    expect(screen.getByText('That is the first signal.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('explains an invalid cursor and still renders the first-page state', () => {
    render(<SignalPageNav nextCursor={null} invalidCursor={true} />)

    expect(
      screen.getByText('That page link was not valid, so this is the newest page.'),
    ).toBeInTheDocument()
    expect(screen.getByText('That is the first signal.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows the invalid-cursor note alongside a valid older link', () => {
    render(<SignalPageNav nextCursor={12} invalidCursor={true} />)

    expect(
      screen.getByText('That page link was not valid, so this is the newest page.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Older Signals' })).toHaveAttribute(
      'href',
      '/signals?cursor=12',
    )
  })
})
