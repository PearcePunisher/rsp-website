import nodemailer from "nodemailer";

const BRAND_BG = "#05080a";
const BRAND_CYAN = "#22D3EE";
const TEXT = "#e6f2f7";
const DIM = "#90a4b0";

function escapeHtml(str: string) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getTransport() {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    return null;
  }
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export async function sendPortalInviteEmail(params: {
  to: string;
  businessName: string;
  contactName?: string;
  inviteUrl?: string;
  loginUrl: string;
  tempPassword?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const transport = getTransport();
  if (!transport) {
    return { sent: false, error: "SMTP not configured" };
  }

  const from =
    process.env.CONTACT_FROM || process.env.CONTACT_TO || process.env.SMTP_USER!;
  const greetingName = params.contactName?.trim()
    ? params.contactName.trim().split(/\s+/)[0]
    : params.businessName;

  const actionBlock = params.inviteUrl
    ? `
      <p style="margin:0 0 20px;color:${DIM};line-height:1.6;">
        Use the link below to set your password and access your Rogue Salad Productions client portal. You can update your business details and upload project photos directly from there.
      </p>
      <p style="margin:0 0 24px;">
        <a href="${escapeHtml(params.inviteUrl)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:${BRAND_CYAN};color:#042830;font-weight:600;text-decoration:none;font-size:14px;">
          Set Password &amp; Open Portal
        </a>
      </p>
      <p style="margin:0 0 8px;font-size:12px;color:${DIM};">
        This link expires in 7 days. If the button does not open, copy and paste this URL:<br/>
        <span style="color:${BRAND_CYAN};word-break:break-all;">${escapeHtml(params.inviteUrl)}</span>
      </p>
    `
    : `
      <p style="margin:0 0 16px;color:${DIM};line-height:1.6;">
        Your Rogue Salad Productions client portal is ready. Sign in below to update your business details and upload photos for our project.
      </p>
      <table role="presentation" style="width:100%;font-size:14px;margin:0 0 20px;border-collapse:collapse;background:#070c10;border:1px solid #162128;border-radius:6px;">
        <tr><td style="padding:10px 14px;color:${DIM};width:110px;">Portal URL</td><td style="padding:10px 14px;"><a href="${escapeHtml(params.loginUrl)}" style="color:${BRAND_CYAN};text-decoration:none;">${escapeHtml(params.loginUrl)}</a></td></tr>
        <tr><td style="padding:10px 14px;color:${DIM};">Email</td><td style="padding:10px 14px;">${escapeHtml(params.to)}</td></tr>
        ${params.tempPassword ? `<tr><td style="padding:10px 14px;color:${DIM};">Password</td><td style="padding:10px 14px;font-family:monospace;">${escapeHtml(params.tempPassword)}</td></tr>` : ""}
      </table>
      <p style="margin:0 0 8px;font-size:12px;color:${DIM};">You can change your password anytime once signed in.</p>
    `;

  const html = `<!doctype html><html lang="en"><head><meta charSet="utf-8" /><title>Client Portal Access</title></head>
  <body style="margin:0;padding:0;background:${BRAND_BG};font-family:Inter,Segoe UI,Arial,sans-serif;color:${TEXT};">
    <table role="presentation" width="100%" cellPadding="0" cellSpacing="0" style="max-width:640px;margin:0 auto;padding:32px;">
      <tr><td style="font-family:Orbitron,Arial,sans-serif;font-size:20px;letter-spacing:1px;font-weight:600;color:${BRAND_CYAN};padding-bottom:24px;">Rogue Salad Productions</td></tr>
      <tr><td style="background:#0c1217;border:1px solid #162128;border-radius:8px;padding:28px;">
        <h1 style="margin:0 0 14px;font-size:20px;color:${TEXT};">Welcome, ${escapeHtml(greetingName)}</h1>
        <p style="margin:0 0 16px;font-size:13px;color:${BRAND_CYAN};">Portal workspace: ${escapeHtml(params.businessName)}</p>
        ${actionBlock}
      </td></tr>
      <tr><td style="padding-top:28px;font-size:12px;line-height:1.4;color:${DIM};">© ${new Date().getFullYear()} Rogue Salad Productions. All rights reserved.</td></tr>
    </table>
  </body></html>`;

  try {
    await transport.sendMail({
      to: params.to,
      from,
      replyTo: process.env.CONTACT_TO || from,
      subject: `Your Rogue Salad Client Portal — ${params.businessName}`,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("[portal/email] invite email failed:", err);
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Failed to send email",
    };
  }
}
