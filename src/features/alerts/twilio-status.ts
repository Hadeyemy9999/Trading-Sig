export type TwilioMappedStatus = 'sent' | 'delivered' | 'failed' | 'ignore'
export type TwilioTargetStatus = 'sent' | 'delivered' | 'failed'

export function mapTwilioStatus(status: string): TwilioMappedStatus {
  switch (status.toLowerCase()) {
    case 'sent':
      return 'sent'
    case 'delivered':
      return 'delivered'
    case 'failed':
    case 'undelivered':
      return 'failed'
    default:
      return 'ignore'
  }
}

export function allowedCurrentStatuses(target: TwilioTargetStatus): Array<'sent' | 'delivered'> {
  switch (target) {
    case 'delivered':
      return ['sent', 'delivered']
    case 'sent':
    case 'failed':
      return ['sent']
  }
}
