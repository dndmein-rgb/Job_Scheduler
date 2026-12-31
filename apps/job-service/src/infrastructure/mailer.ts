import { logger } from "../config/logger.js";

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/**
 * Dev mailer: writes the email to the logs instead of sending it.
 * For production, implement Mailer with SMTP (e.g. nodemailer) or a provider API
 * (Postmark, SES, Resend) and export that instance instead.
 */
class ConsoleMailer implements Mailer {
  async send(message: MailMessage): Promise<void> {
    logger.info("Email (dev, not sent)", {
      to: message.to,
      subject: message.subject,
      body: message.text,
    });
  }
}

export const mailer: Mailer = new ConsoleMailer();