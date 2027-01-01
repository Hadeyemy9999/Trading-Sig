export type ForgotPasswordFormState = {
  status: 'idle' | 'error' | 'sent'
  message: string
}
