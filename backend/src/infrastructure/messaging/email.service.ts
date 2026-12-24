import nodemailer, { Transporter } from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { escapeHtml, stripHeaderNewlines } from './sanitize';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export class NodemailerEmailService implements EmailSender {
  private readonly transporter: Transporter | null;

  constructor() {
    if (env.SMTP_HOST) {
      this.transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth:
          env.SMTP_USER && env.SMTP_PASS
            ? {
                user: env.SMTP_USER,
                pass: env.SMTP_PASS,
              }
            : undefined,
      });
      logger.info('SMTP email transport configured', { host: env.SMTP_HOST, port: env.SMTP_PORT });
    } else {
      this.transporter = null;
      logger.info('SMTP_HOST not set; email notifications will be logged in development mode');
    }
  }

  public async send(message: EmailMessage): Promise<void> {
    const safeSubject = stripHeaderNewlines(message.subject);

    if (!this.transporter) {
      logger.info('[EMAIL DISPATCH - DEV MODE]', {
        from: env.SMTP_FROM,
        to: message.to,
        subject: safeSubject,
        text: message.text,
      });
      return;
    }

    await this.transporter.sendMail({
      from: env.SMTP_FROM,
      to: message.to,
      subject: safeSubject,
      text: message.text,
      html: message.html ?? `<p>${escapeHtml(message.text)}</p>`,
    });

    logger.info('Email sent successfully', {
      to: message.to,
      subject: safeSubject,
    });
  }
}
