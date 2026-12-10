import fs from "node:fs";
import path from "node:path";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

export interface EmailAdapter {
  readonly driver: string;
  send(message: EmailMessage): Promise<{ ok: boolean; message: string }>;
}

/**
 * Development adapter: writes messages to data/outbox so they can be inspected
 * without sending anything. This is the default and is labelled as such in the UI.
 */
export class ConsoleEmailAdapter implements EmailAdapter {
  readonly driver = "console";
  private outbox: string;

  constructor(outbox?: string) {
    let root = process.cwd();
    for (let i = 0; i < 6; i += 1) {
      if (fs.existsSync(path.join(root, "apps", "web"))) break;
      const parent = path.dirname(root);
      if (parent === root) break;
      root = parent;
    }
    this.outbox = outbox ?? process.env.EMAIL_OUTBOX_DIR ?? path.join(root, "data", "outbox");
  }

  async send(message: EmailMessage): Promise<{ ok: boolean; message: string }> {
    await fs.promises.mkdir(this.outbox, { recursive: true });
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const file = path.join(this.outbox, `${id}.json`);
    await fs.promises.writeFile(
      file,
      JSON.stringify({ ...message, driver: "console", queuedAt: new Date().toISOString() }, null, 2),
    );
    // Deliberately does not log the body: government messages may contain
    // sensitive information and logs are broadly readable.
    console.info(`[email:console] queued message to ${message.to} (${message.subject}) → ${file}`);
    return { ok: true, message: "Captured by the development email adapter (not sent)." };
  }
}

/**
 * SMTP is not implemented in this environment: no SMTP credentials exist and we
 * will not claim a live integration we cannot test. Returning a hard error keeps
 * the system honest rather than silently dropping notifications.
 */
export class UnconfiguredSmtpAdapter implements EmailAdapter {
  readonly driver = "smtp";
  async send(): Promise<{ ok: boolean; message: string }> {
    throw new Error(
      "SMTP delivery is not configured. Set EMAIL_DRIVER=console for local development, or implement and test the SMTP adapter with authorised credentials.",
    );
  }
}

let adapter: EmailAdapter | null = null;

export function getEmailAdapter(): EmailAdapter {
  if (adapter) return adapter;
  const driver = (process.env.EMAIL_DRIVER ?? "console").toLowerCase();
  adapter = driver === "smtp" && process.env.SMTP_HOST ? new UnconfiguredSmtpAdapter() : new ConsoleEmailAdapter();
  return adapter;
}

/** Templates are plain text so they stay accessible and diff-friendly. */
export function correctionNoticeEmail(input: {
  applicantName: string;
  permitNumber: string;
  municipality: string;
  dueDate: string;
  itemCount: number;
  portalUrl: string;
}): EmailMessage {
  return {
    to: "",
    subject: `${input.municipality}: corrections requested for ${input.permitNumber}`,
    text: [
      `Hello ${input.applicantName},`,
      "",
      `Your application ${input.permitNumber} needs ${input.itemCount} correction${input.itemCount === 1 ? "" : "s"} before review can continue.`,
      `Please respond by ${input.dueDate}.`,
      "",
      `Open your application: ${input.portalUrl}`,
      "",
      `This message was prepared in the CivicLayer demonstration environment.`,
    ].join("\n"),
  };
}
