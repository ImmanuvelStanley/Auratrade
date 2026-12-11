const nodemailer = require('nodemailer');
const axios = require('axios');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatNonLinkEmail(email) {
  return escapeHtml(email).replace(/@/g, '&#8203;@&#8203;').replace(/\./g, '&#8203;.');
}

function renderAuraEmailShell({
  title,
  preheader,
  categoryLabel = 'SECURITY',
  bodyHtml,
  securityNote = "If you didn't request this email, you can safely ignore it. Never share verification codes with anyone."
}) {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;-webkit-font-smoothing:antialiased;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#0f172a;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader || title)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
          <!-- Top Brand Accent -->
          <tr>
            <td style="height:4px;background-color:#080c0e;background-image:linear-gradient(90deg,#080c0e 0%,#d4a238 50%,#059669 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding:24px 32px 20px 32px;border-bottom:1px solid #f1f5f9;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="center" valign="middle" width="32" height="32" style="width:32px;height:32px;background-color:#080c0e;border-radius:8px;color:#efc66d;font-size:17px;font-weight:800;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;line-height:32px;">A</td>
                        <td style="padding-left:10px;font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#080c0e;">AuraTrade</td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#f8fafc;border:1px solid #e2e8f0;color:#475569;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">${escapeHtml(categoryLabel)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:32px 32px 28px 32px;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Security Footer Note -->
          <tr>
            <td style="padding:0 32px 24px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
                <tr>
                  <td style="padding:12px 16px;font-size:12px;line-height:1.55;color:#64748b;">
                    ${escapeHtml(securityNote)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Legal Footer -->
          <tr>
            <td style="padding:18px 32px;background-color:#fafafa;border-top:1px solid #f1f5f9;text-align:center;">
              <p style="margin:0 0 4px 0;font-size:12px;font-weight:600;color:#334155;">AuraTrade · Institutional Market Workstation</p>
              <p style="margin:0;font-size:11px;color:#94a3b8;">
                &copy; ${year} AuraTrade. All rights reserved. &middot;
                <a href="https://www.auratrade.in" style="color:#64748b;text-decoration:none;">www.auratrade.in</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

class NotificationService {
  constructor() {
    this.emailTransporter = null;
    this.etherealTransporter = null;
  }

  getTwilioClient() {
    require('dotenv').config();
    const twilioSid = process.env.TWILIO_ACCOUNT_SID;
    const twilioAuth = process.env.TWILIO_AUTH_TOKEN;
    if (twilioSid && twilioAuth) {
      try {
        const twilio = require('twilio');
        return twilio(twilioSid.trim(), twilioAuth.trim());
      } catch (err) {
        console.error('[NotificationService] Failed to initialize Twilio:', err.message);
      }
    }
    return null;
  }

  getEmailTransporter() {
    require('dotenv').config();
    const smtpUser = (process.env.SMTP_USER || '').trim();
    const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
    if (!smtpUser || !smtpPass) {
      return null;
    }
    const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const smtpPort = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 465;

    return nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: {
        user: smtpUser,
        pass: smtpPass
      },
      tls: {
        rejectUnauthorized: process.env.NODE_ENV === 'production'
      }
    });
  }

  // Send real email OTP (for registration, MFA login, and OAuth verification)
  async sendEmailOtp(toEmail, code, purpose = 'register') {
    const isRegister = purpose === 'register';
    const isOauth = purpose === 'oauth' || purpose === 'oauth_verify';
    const subject = isOauth
      ? `${code} is your AuraTrade sign-in confirmation code`
      : isRegister
        ? `${code} is your AuraTrade registration verification code`
        : `${code} is your AuraTrade verification code`;
    const heading = isOauth
      ? 'Confirm your sign-in'
      : isRegister
        ? 'Verify your email address'
        : 'Your verification code';
    const actionText = isOauth
      ? `We received a request to sign in to your AuraTrade account (${formatNonLinkEmail(toEmail)}) with Google or Apple. Enter the verification code below to continue.`
      : isRegister
        ? `Welcome to AuraTrade. Enter the 6-digit verification code below to confirm ${formatNonLinkEmail(toEmail)} and complete your account setup.`
        : `Enter the 6-digit verification code below to authenticate your AuraTrade account (${formatNonLinkEmail(toEmail)}).`;

    const htmlContent = renderAuraEmailShell({
      title: subject,
      preheader: `${code} is your AuraTrade verification code. Valid for 5 minutes.`,
      categoryLabel: isRegister ? 'VERIFICATION' : 'SIGN-IN CODE',
      bodyHtml: `
        <h1 style="margin:0 0 10px 0;font-size:22px;font-weight:700;letter-spacing:-0.02em;color:#0f172a;line-height:1.3;">
          ${escapeHtml(heading)}
        </h1>
        <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#475569;">
          ${actionText}
        </p>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin:0 0 20px 0;">
          <tr>
            <td align="center" style="padding:22px 20px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#64748b;margin-bottom:10px;">
                One-Time Verification Code
              </div>
              <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#080c0e;padding-left:10px;line-height:1.2;">
                ${escapeHtml(code)}
              </div>
              <div style="margin-top:12px;font-size:12px;color:#b45309;font-weight:600;">
                Expires in 5 minutes
              </div>
            </td>
          </tr>
        </table>
      `,
      securityNote: "If you didn't request this verification code, you can safely ignore this message. AuraTrade staff will never ask you for this code."
    });

    const textContent = `${heading}\n\nYour AuraTrade verification code is: ${code}\nThis code expires in 5 minutes.\n\nIf you did not request this code, you can safely ignore this email.\n— AuraTrade Security`;

    // 1. If real SMTP (Gmail, Outlook, etc.) is configured in .env
    const transporter = this.getEmailTransporter();
    if (transporter) {
      try {
        const smtpUser = (process.env.SMTP_USER || '').trim();
        const fromAddress = (process.env.SMTP_FROM || '').trim() || `"AuraTrade Security" <${smtpUser}>`;
        await transporter.sendMail({
          from: fromAddress,
          to: toEmail,
          subject,
          text: textContent,
          html: htmlContent
        });
        console.log(`✉️ [REAL EMAIL DELIVERED via Gmail] Verification code sent to ${toEmail}`);
        return { delivered: true, method: 'smtp', destination: toEmail };
      } catch (err) {
        console.error(`❌ [EMAIL DELIVERY ERROR] Failed to send email to ${toEmail}:`, err.message);
        if (process.env.NODE_ENV === 'production') {
          return { delivered: false, method: 'smtp', error: err.message, destination: toEmail };
        }
      }
    }

    if (process.env.NODE_ENV === 'production') {
      return { delivered: false, method: 'smtp', error: 'SMTP_USER / SMTP_PASS not configured', destination: toEmail };
    }

    // 2. Zero-config fallback: Send through real hosted Ethereal Mail inbox
    try {
      if (!this.etherealTransporter) {
        const testAccount = await nodemailer.createTestAccount();
        this.etherealTransporter = nodemailer.createTransport({
          host: 'smtp.ethereal.email',
          port: 587,
          secure: false,
          auth: {
            user: testAccount.user,
            pass: testAccount.pass
          }
        });
      }

      const info = await this.etherealTransporter.sendMail({
        from: '"AuraTrade Security" <security@auratrade.in>',
        to: toEmail,
        subject,
        text: textContent,
        html: htmlContent
      });

      const previewUrl = nodemailer.getTestMessageUrl(info);
      console.log(`\n======================================================`);
      console.log(`✉️ [REAL EMAIL SENT via Ethereal Inbox]`);
      console.log(`   To: ${toEmail}`);
      console.log(`   Verification Code: >>> [ ${code} ] <<<`);
      console.log(`   🔗 View Delivered Email: ${previewUrl}`);
      console.log(`   💡 Configure SMTP_USER & SMTP_PASS in Vercel for personal inbox delivery`);
      console.log(`======================================================\n`);

      return {
        delivered: true,
        method: 'ethereal',
        previewUrl,
        notice: 'Sent to virtual test inbox. Add SMTP_USER & SMTP_PASS to Vercel for personal Gmail delivery.'
      };
    } catch (err) {
      console.error('[NotificationService] Ethereal fallback failed:', err.message);
    }

    // Terminal fallback
    console.log(`\n======================================================`);
    console.log(`📧 [EMAIL GATEWAY] OTP for ${toEmail}`);
    console.log(`   Verification Code: >>> [ ${code} ] <<<`);
    console.log(`======================================================\n`);
    return {
      delivered: false,
      method: 'terminal-fallback',
      notice: 'Configure SMTP_USER & SMTP_PASS in Vercel for personal Gmail delivery.'
    };
  }

  // Send real Password Reset Email with clickable link & backup code
  async sendPasswordResetEmail(toEmail, resetToken, resetCode) {
    const rawOrigin = process.env.APP_URL || process.env.CLIENT_URL || 'https://www.auratrade.in';
    const baseUrl = String(rawOrigin).split(',')[0].trim() || 'https://www.auratrade.in';
    const resetUrl = `${baseUrl.replace(/\/$/, '')}/?action=reset-password&token=${encodeURIComponent(resetToken)}&email=${encodeURIComponent(toEmail)}`;
    const subject = `Reset your AuraTrade password`;

    const htmlContent = renderAuraEmailShell({
      title: subject,
      preheader: `Use code ${resetCode} or click the secure button to reset your AuraTrade password. Valid for 5 minutes.`,
      categoryLabel: 'ACCOUNT RECOVERY',
      bodyHtml: `
        <h1 style="margin:0 0 10px 0;font-size:22px;font-weight:700;letter-spacing:-0.02em;color:#0f172a;line-height:1.3;">
          Reset your password
        </h1>
        <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#475569;">
          We received a password reset request for <span style="color:#0f172a;font-weight:600;text-decoration:none;">${formatNonLinkEmail(toEmail)}</span>. Click the button below to choose a new password, or enter the 6-digit security code directly in the app.
        </p>

        <!-- Primary Action Button -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
          <tr>
            <td align="center">
              <a href="${escapeHtml(resetUrl)}" target="_blank" style="display:inline-block;background-color:#080c0e;color:#efc66d;text-decoration:none;font-size:14px;font-weight:700;letter-spacing:0.01em;padding:13px 30px;border-radius:8px;">
                Reset Password
              </a>
            </td>
          </tr>
        </table>

        <!-- Divider -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">
          <tr>
            <td style="border-top:1px solid #e2e8f0;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
        </table>

        <!-- Backup 6-Digit Security Code -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin:0 0 20px 0;">
          <tr>
            <td align="center" style="padding:20px 20px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#64748b;margin-bottom:8px;">
                Or Enter 6-Digit Security Code
              </div>
              <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace;font-size:32px;font-weight:800;letter-spacing:10px;color:#080c0e;padding-left:10px;line-height:1.2;">
                ${escapeHtml(resetCode)}
              </div>
              <div style="margin-top:10px;font-size:12px;color:#b45309;font-weight:600;">
                Reset link and code expire in 5 minutes
              </div>
            </td>
          </tr>
        </table>

        <!-- Clean Fallback Link -->
        <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">
          If the button above doesn't work, <a href="${escapeHtml(resetUrl)}" target="_blank" style="color:#0f172a;font-weight:600;text-decoration:underline;">open the secure reset page directly</a> or copy this link into your browser:
        </p>
        <p style="margin:6px 0 0 0;padding:8px 10px;background-color:#f8fafc;border:1px solid #f1f5f9;border-radius:6px;font-family:'SFMono-Regular',Consolas,Menlo,monospace;font-size:11px;line-height:1.45;color:#64748b;word-break:break-all;">
          ${escapeHtml(resetUrl)}
        </p>
      `,
      securityNote: "If you didn't request a password reset, you can safely ignore this email. Your existing password will remain unchanged."
    });

    const textContent = `Reset your AuraTrade password\n\nWe received a request to reset the password for ${toEmail}.\n\n6-Digit Security Code: ${resetCode}\nOr open this link: ${resetUrl}\n\nThis reset link and code expire in 5 minutes.\nIf you didn't request this, you can safely ignore this email.\n— AuraTrade Security`;

    const transporter = this.getEmailTransporter();
    if (transporter) {
      try {
        const smtpUser = (process.env.SMTP_USER || '').trim();
        const fromAddress = process.env.SMTP_FROM || `"AuraTrade Security" <${smtpUser}>`;
        await transporter.sendMail({
          from: fromAddress,
          to: toEmail,
          subject,
          text: textContent,
          html: htmlContent
        });
        console.log(`✉️ [REAL PASSWORD RESET EMAIL DELIVERED via Gmail] Sent to ${toEmail}`);
        return { delivered: true, method: 'smtp', destination: toEmail, resetUrl };
      } catch (err) {
        console.error(`❌ [EMAIL DELIVERY ERROR] Failed to send reset email to ${toEmail}:`, err.message);
      }
    }

    // Ethereal Fallback
    try {
      if (!this.etherealTransporter) {
        const testAccount = await nodemailer.createTestAccount();
        this.etherealTransporter = nodemailer.createTransport({
          host: 'smtp.ethereal.email',
          port: 587,
          secure: false,
          auth: {
            user: testAccount.user,
            pass: testAccount.pass
          }
        });
      }

      const info = await this.etherealTransporter.sendMail({
        from: '"AuraTrade Security" <security@auratrade.in>',
        to: toEmail,
        subject,
        text: textContent,
        html: htmlContent
      });

      const previewUrl = nodemailer.getTestMessageUrl(info);
      console.log(`\n======================================================`);
      console.log(`✉️ [PASSWORD RESET SENT via Ethereal Inbox]`);
      console.log(`   To: ${toEmail}`);
      console.log(`   🔗 Direct Reset URL: ${resetUrl}`);
      console.log(`   Verification Code: >>> [ ${resetCode} ] <<<`);
      console.log(`   🔗 View Delivered Email: ${previewUrl}`);
      console.log(`======================================================\n`);

      return {
        delivered: true,
        method: 'ethereal',
        previewUrl,
        resetUrl,
        notice: 'Sent to virtual test inbox. Add SMTP_USER & SMTP_PASS to Vercel for personal Gmail delivery.'
      };
    } catch (err) {
      console.error('[NotificationService] Ethereal reset email fallback failed:', err.message);
    }

    return {
      delivered: false,
      method: 'terminal-fallback',
      resetUrl,
      notice: 'Configure SMTP_USER & SMTP_PASS in Vercel for personal Gmail delivery.'
    };
  }

  // Send real SMS OTP
  async sendSmsOtp(toPhone, code, purpose = 'login') {
    require('dotenv').config();
    const textMessage = `AuraTrade Security Code: ${code}. Valid for 5 minutes. Do not share with anyone.`;
    
    // Normalize to clean E.164 format (e.g. +919791359491)
    let cleanPhone = toPhone.replace(/[\s\(\)\-]/g, '').trim();
    if (!cleanPhone.startsWith('+')) {
      cleanPhone = '+' + cleanPhone;
    }

    // Option 1: Twilio SMS Gateway (Worldwide via official REST API)
    const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
    const twilioAuth = (process.env.TWILIO_AUTH_TOKEN || '').trim();
    const twilioFromNumber = (process.env.TWILIO_PHONE_NUMBER || '').trim();
    let twilioNotice = null;

    if (twilioSid && twilioAuth && twilioFromNumber) {
      try {
        const authHeader = 'Basic ' + Buffer.from(`${twilioSid}:${twilioAuth}`).toString('base64');
        const params = new URLSearchParams();
        params.append('To', cleanPhone);
        params.append('From', twilioFromNumber);
        params.append('Body', textMessage);

        const res = await axios.post(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
          params.toString(),
          {
            headers: {
              Authorization: authHeader,
              'Content-Type': 'application/x-www-form-urlencoded'
            }
          }
        );
        console.log(`📱 [REAL SMS DELIVERED via Twilio] SID: ${res.data?.sid} to ${cleanPhone}`);
        return { delivered: true, method: 'twilio', destination: cleanPhone, sid: res.data?.sid };
      } catch (err) {
        twilioNotice = err.response?.data?.message || err.message;
        console.error(`❌ [TWILIO SMS ERROR] Failed to send SMS to ${cleanPhone}:`, twilioNotice);
      }
    }

    // Option 2: Fast2SMS Gateway (Popular for direct Indian mobile numbers)
    let fast2smsNotice = null;
    if (process.env.FAST2SMS_API_KEY) {
      try {
        const normalizedDigits = cleanPhone.replace(/\D/g, '').slice(-10);
        const res = await axios.post(
          'https://www.fast2sms.com/dev/bulkV2',
          {
            route: 'otp',
            variables_values: code,
            numbers: normalizedDigits
          },
          {
            headers: {
              authorization: process.env.FAST2SMS_API_KEY.trim(),
              'Content-Type': 'application/json'
            }
          }
        );
        if (res.data && res.data.return) {
          console.log(`📱 [REAL SMS DELIVERED via Fast2SMS] To: ${normalizedDigits}`);
          return { delivered: true, method: 'fast2sms', destination: normalizedDigits };
        } else if (res.data && res.data.message) {
          fast2smsNotice = Array.isArray(res.data.message) ? res.data.message.join(', ') : res.data.message;
          console.warn(`⚠️ [FAST2SMS GATEWAY NOTICE] ${fast2smsNotice}`);
        }
      } catch (err) {
        fast2smsNotice = err.response?.data?.message || err.message;
        console.error(`❌ [FAST2SMS ERROR] Failed to send SMS to ${cleanPhone}:`, fast2smsNotice);
      }
    }

    // If SMS gateway not yet configured or returned warning, log to server terminal
    console.log(`\n======================================================`);
    console.log(`📱 [SMS GATEWAY] Mobile OTP for ${cleanPhone}`);
    console.log(`   Verification Code: >>> [ ${code} ] <<<`);
    if (twilioNotice) {
      console.log(`   ⚠️ Twilio Status: ${twilioNotice}`);
    }
    if (fast2smsNotice) {
      console.log(`   ⚠️ Fast2SMS Status: ${fast2smsNotice}`);
    }
    console.log(`======================================================\n`);

    return {
      delivered: false,
      method: 'terminal-fallback',
      requiresSetup: !process.env.FAST2SMS_API_KEY && !process.env.TWILIO_ACCOUNT_SID,
      notice: twilioNotice ? `Twilio: ${twilioNotice}` : (fast2smsNotice ? `Fast2SMS: ${fast2smsNotice}` : 'Carrier SMS gateway not configured.')
    };
  }

  async sendAlertEmail(toEmail, symbol, title, message) {
    if (!toEmail || !String(toEmail).includes('@')) {
      return { delivered: false, reason: 'No valid recipient email' };
    }
    const transporter = this.getEmailTransporter();
    const alertTitle = title || `${symbol || 'Market'} Alert Triggered`;
    const subject = `AuraTrade Alert: ${alertTitle}`;
    const html = renderAuraEmailShell({
      title: subject,
      preheader: `${alertTitle} — ${message || ''}`.slice(0, 140),
      categoryLabel: 'MARKET ALERT',
      bodyHtml: `
        <div style="display:inline-block;padding:4px 10px;border-radius:6px;background-color:#ecfdf5;border:1px solid #a7f3d0;color:#047857;font-family:'SFMono-Regular',Consolas,Menlo,monospace;font-size:12px;font-weight:700;margin-bottom:14px;">
          ${escapeHtml(symbol || 'ALERT')}
        </div>
        <h1 style="margin:0 0 10px 0;font-size:20px;font-weight:700;letter-spacing:-0.02em;color:#0f172a;line-height:1.3;">
          ${escapeHtml(alertTitle)}
        </h1>
        <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
          ${escapeHtml(message)}
        </p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td align="left">
              <a href="https://www.auratrade.in/?tab=dashboard&amp;symbol=${encodeURIComponent(symbol || 'NVDA')}" target="_blank" style="display:inline-block;background-color:#080c0e;color:#efc66d;text-decoration:none;font-size:13px;font-weight:700;padding:11px 22px;border-radius:8px;">
                Open Live Chart
              </a>
            </td>
          </tr>
        </table>
      `,
      securityNote: 'You received this alert because you configured an automated trigger in AuraTrade Watchlist & Alerts. Manage alerts anytime from your workstation.'
    });
    const text = `${alertTitle}\n\n${message}\n\nOpen chart: https://www.auratrade.in/?tab=dashboard&symbol=${encodeURIComponent(symbol || 'NVDA')}\n— AuraTrade Alerts`;
    if (transporter) {
      try {
        const fromAddress = process.env.SMTP_FROM || `"AuraTrade Alerts" <${(process.env.SMTP_USER || 'alerts@auratrade.in').trim()}>`;
        await transporter.sendMail({ from: fromAddress, to: toEmail, subject, text, html });
        return { delivered: true, method: 'smtp', destination: toEmail };
      } catch (err) {
        console.warn('[NotificationService] Alert email send failed:', err.message);
      }
    }
    console.log(`🔔 [ALERT EMAIL DISPATCH] To: ${toEmail} | ${subject} -> ${message}`);
    return { delivered: false, method: 'terminal-fallback', destination: toEmail };
  }

  async dispatchAlertWebhook(webhookUrl, payload) {
    const raw = String(webhookUrl || '').trim();
    if (!/^https?:\/\//i.test(raw)) {
      return { delivered: false, reason: 'Invalid webhook protocol' };
    }
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
      const isPrivateHost =
        host === 'localhost' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host === '169.254.169.254' ||
        host.endsWith('.internal') ||
        host.endsWith('.local') ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^(fc|fd|fe80)/i.test(host);
      if (isPrivateHost) {
        return { delivered: false, reason: 'Blocked restricted private/metadata host' };
      }
      await axios.post(parsed.toString(), payload, {
        timeout: 3500,
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'AuraTrade-AlertWebhook/1.0' }
      });
      return { delivered: true, url: parsed.hostname };
    } catch (err) {
      console.warn('[NotificationService] Alert webhook dispatch failed:', err.message);
      return { delivered: false, error: err.message };
    }
  }
}

module.exports = new NotificationService();
