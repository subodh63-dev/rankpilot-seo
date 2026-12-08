import nodemailer from "nodemailer";

let transporter;

function getTransporter() {
  if (transporter) return transporter;

  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASS
  } = process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error("Gmail SMTP configuration is missing");
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 465),
    secure: SMTP_SECURE === "true",
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS
    }
  });

  return transporter;
}

export async function sendEmail({
  to,
  subject,
  text,
  html
}) {
  const mailer = getTransporter();

  return mailer.sendMail({
    from: `"RankPilot SEO" <${process.env.SMTP_USER}>`,
    to,
    subject,
    text,
    html
  });
}

export async function sendOtpEmail(email, code, purpose) {
  const descriptions = {
    register: "verify your RankPilot account",
    login: "sign in to your RankPilot account",
    reset: "reset your RankPilot password"
  };

  const action = descriptions[purpose];

  return sendEmail({
    to: email,
    subject: "Your RankPilot verification code",
    text: `Your RankPilot verification code is ${code}. It expires in 10 minutes. Use this code to ${action}. If you did not request this, ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;color:#172033">
        <h2 style="color:#2563eb">RankPilot SEO</h2>
        <p>Your verification code to ${action}:</p>
        <div style="font-size:30px;font-weight:bold;letter-spacing:8px;padding:18px;background:#f1f5f9;text-align:center;border-radius:10px">
          ${code}
        </div>
        <p>This code expires in <strong>10 minutes</strong>.</p>
        <p>If you did not request this code, you can safely ignore this email.</p>
      </div>
    `
  });
}