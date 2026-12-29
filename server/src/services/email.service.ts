import nodemailer, {
  type SendMailOptions,
} from "nodemailer";
import { env } from "../config/env.js";

type MailTransport = {
  sendMail(message: SendMailOptions): Promise<unknown>;
};

export interface VerificationEmailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

function hasAcceptedRecipient(result: unknown): boolean {
  if (typeof result !== "object" || result === null || !("accepted" in result)) {
    return false;
  }
  return Array.isArray(result.accepted) && result.accepted.length > 0;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function createVerificationEmailMessage(
  from: string,
  to: string,
  fullName: string,
  token: string,
  frontendUrl: string,
): VerificationEmailMessage {
  const verificationUrl = new URL("/verify-email", frontendUrl);
  verificationUrl.searchParams.set("token", token);
  const safeName = escapeHtml(fullName);
  const link = verificationUrl.toString();

  return {
    from,
    to,
    subject: "Verify your Santri Tour & Travel account",
    text: `Hello ${fullName},\n\nVerify your email address using this link:\n${link}\n\nIf you did not create this account, you can ignore this email.`,
    html: `<p>Hello ${safeName},</p><p>Verify your email address using the link below:</p><p><a href="${link}">Verify email address</a></p><p>If you did not create this account, you can ignore this email.</p>`,
  };
}

export function createPasswordResetEmailMessage(
  from: string,
  to: string,
  token: string,
  frontendUrl: string,
): VerificationEmailMessage {
  const resetUrl = new URL("/reset-password", frontendUrl);
  resetUrl.searchParams.set("token", token);
  const link = resetUrl.toString();
  const safeLink = escapeHtml(link);

  return {
    from,
    to,
    subject: "Reset your Santri Tour & Travel password",
    text: `Hello,\n\nUse this link to reset your password:\n${link}\n\nIf you did not request a password reset, you can ignore this email.`,
    html: `<p>Hello,</p><p>Use the link below to reset your password:</p><p><a href="${safeLink}">Reset password</a></p><p>If you did not request a password reset, you can ignore this email.</p>`,
  };
}

let transporter: MailTransport | undefined;

function getTransport(): MailTransport {
  const smtp = env.smtp;
  if (!smtp) {
    throw new Error("SMTP is not configured.");
  }

  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
    });
  }

  return transporter;
}

export async function sendVerificationEmail(
  to: string,
  fullName: string,
  token: string,
  transport?: MailTransport,
  frontendUrl = env.frontendUrl,
  from = env.smtp?.from,
): Promise<void> {
  if (!frontendUrl) {
    throw new Error("FRONTEND_URL is not configured.");
  }
  if (!from) {
    throw new Error("SMTP is not configured.");
  }

  const message: SendMailOptions = createVerificationEmailMessage(
    from,
    to,
    fullName,
    token,
    frontendUrl,
  );
  const result = await (transport ?? getTransport()).sendMail(message);
  if (!hasAcceptedRecipient(result)) {
    throw new Error("SMTP did not accept the verification recipient.");
  }
}

export async function sendPasswordResetEmail(
  to: string,
  token: string,
  transport?: MailTransport,
  frontendUrl = env.frontendUrl,
  from = env.smtp?.from,
): Promise<void> {
  if (!frontendUrl) {
    throw new Error("FRONTEND_URL is not configured.");
  }
  if (!from) {
    throw new Error("SMTP is not configured.");
  }

  const message: SendMailOptions = createPasswordResetEmailMessage(
    from,
    to,
    token,
    frontendUrl,
  );
  const result = await (transport ?? getTransport()).sendMail(message);
  if (!hasAcceptedRecipient(result)) {
    throw new Error("SMTP did not accept the password reset recipient.");
  }
}
