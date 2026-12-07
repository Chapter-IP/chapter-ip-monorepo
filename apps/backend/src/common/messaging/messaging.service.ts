import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

const SENDGRID_SEND_URL = 'https://api.sendgrid.com/v3/mail/send'

export type TEmail = { to: string; subject: string; text: string; html: string }

@Injectable()
export class CommonMessagingService {
  private logger = new Logger(this.constructor.name)

  constructor(private readonly configService: ConfigService) {}

  async sendEmail(email: TEmail): Promise<void> {
    const apiKey = this.configService.get<string>('messaging.sendgridApiKey')
    if (!apiKey) {
      this.logger.warn(`SendGrid is not configured, email to ${email.to} not sent: ${email.subject}\n${email.text}`)
      return
    }

    const response = await fetch(SENDGRID_SEND_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: email.to }] }],
        from: { email: this.configService.getOrThrow<string>('messaging.fromEmail') },
        subject: email.subject,
        content: [
          { type: 'text/plain', value: email.text },
          { type: 'text/html', value: email.html },
        ],
      }),
    })
    if (!response.ok) {
      throw new Error(`Cannot send email (${response.status}): ${await response.text()}`)
    }
  }
}
