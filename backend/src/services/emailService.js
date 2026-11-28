import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Config } from '../models/Config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
- Searches common .env file locations on disk to extract variables directly if PM2 cached old env.
 */
function readEnvVarFromDisk(varName) {
  const candidateFiles = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'backend/.env'),
    path.resolve(__dirname, '../../.env'),
    path.resolve(__dirname, '../../../.env'),
    '/var/www/BookList-V2/backend/.env',
    '/var/www/BookList-V2/.env'
  ];

  for (const envFile of candidateFiles) {
    try {
      if (fs.existsSync(envFile)) {
        const text = fs.readFileSync(envFile, 'utf8');
        const regex = new RegExp(`^\\s*${varName}\\s*=\\s*(.+)$`, 'm');
        const match = text.match(regex);
        if (match && match[1]) {
          const val = match[1].trim().replace(/^["']|["']$/g, '');
          if (val.length > 0) {
            process.env[varName] = val;
            return val;
          }
        }
      }
    } catch {}
  }
  return null;
}

/**
- Safely resolves a valid From address.
- If user is an API key (like ZeptoMail 'emailapikey' or SendGrid 'apikey'),
- ensure the From address uses a valid configured sender email rather than the username.
 */
export const resolveFromAddress = (smtpConfig) => {
  if (smtpConfig?.from && smtpConfig.from.trim()) {
    return smtpConfig.from.trim();
  }
  const zeptoFrom = process.env.ZEPTOMAIL_FROM_ADDRESS || readEnvVarFromDisk('ZEPTOMAIL_FROM_ADDRESS');
  if (zeptoFrom && zeptoFrom.trim()) {
    const name = process.env.ZEPTOMAIL_FROM_NAME || readEnvVarFromDisk('ZEPTOMAIL_FROM_NAME') || 'MyDeepwork';
    return `"${name}" <${zeptoFrom.trim()}>`;
  }
  if (process.env.SMTP_FROM && process.env.SMTP_FROM.trim()) {
    return process.env.SMTP_FROM.trim();
  }
  if (smtpConfig?.user && smtpConfig.user.includes('@')) {
    return `"MyDeepwork" <${smtpConfig.user.trim()}>`;
  }
  return '"MyDeepwork" <hello@wowos.in>';
};

/**
- Resolves the ZeptoMail API Key from environment, disk fallback, or database.
 */
export const getZeptoMailApiKey = (customKey) => {
  if (customKey && typeof customKey === 'string' && customKey.trim().length > 10) {
    return customKey.trim().replace(/^["']|["']$/g, '');
  }
  if (process.env.ZEPTOMAIL_API_KEY && process.env.ZEPTOMAIL_API_KEY.trim()) {
    return process.env.ZEPTOMAIL_API_KEY.trim().replace(/^["']|["']$/g, '');
  }
  if (process.env.SMTP_PASS && (process.env.SMTP_PASS.includes('Zoho-enczapikey') || process.env.SMTP_HOST?.includes('zeptomail'))) {
    return process.env.SMTP_PASS.trim().replace(/^["']|["']$/g, '');
  }
  // Disk fallback if PM2 did not reload the updated .env file
  const diskKey = readEnvVarFromDisk('ZEPTOMAIL_API_KEY');
  if (diskKey) return diskKey;

  return null;
};

/**
- Resolves sender object ({ address, name }) for ZeptoMail REST API payload.
 */
export const getZeptoMailSender = (customSender) => {
  if (customSender && customSender.address) {
    return {
      address: customSender.address.trim(),
      name: customSender.name?.trim() || 'MyDeepwork'
    };
  }
  const fromAddr = process.env.ZEPTOMAIL_FROM_ADDRESS || readEnvVarFromDisk('ZEPTOMAIL_FROM_ADDRESS') || '';
  const fromName = process.env.ZEPTOMAIL_FROM_NAME || readEnvVarFromDisk('ZEPTOMAIL_FROM_NAME') || 'MyDeepwork';
  if (fromAddr) {
    return { address: fromAddr.trim(), name: fromName.trim() };
  }
  const smtpFrom = process.env.SMTP_FROM || readEnvVarFromDisk('SMTP_FROM');
  if (smtpFrom) {
    const match = smtpFrom.match(/^(?:"?([^"<]+)"?\s*)?<?([^>]+)>?$/);
    if (match) {
      return {
        name: (match[1] || 'MyDeepwork').trim(),
        address: (match[2] || 'hello@wowos.in').trim()
      };
    }
  }
  return { address: 'hello@wowos.in', name: 'MyDeepwork' };
};

/**
- Sends an email using Zoho ZeptoMail HTTPS REST API.
- Uses native fetch() on port 443 — bypasses all VPS SMTP firewall blocks.
 */
export async function sendEmailViaZeptoMail({ toEmail, toName = '', subject, html, text, apiKey }) {
  const token = apiKey || getZeptoMailApiKey();
  if (!token) {
    throw new Error('ZeptoMail API key is not configured.');
  }

  const sender = getZeptoMailSender();
  const cleanAuth = token.startsWith('Zoho-enczapikey') ? token : `Zoho-enczapikey ${token}`;

  const endpoints = [
    'https://api.zeptomail.in/v1.1/email',
    'https://api.zeptomail.com/v1.1/email'
  ];

  let lastError = null;

  for (const endpoint of endpoints) {
    try {
      const payload = {
        from: {
          address: sender.address,
          name: sender.name
        },
        to: [
          {
            email_address: {
              address: toEmail.trim(),
              name: toName || toEmail.trim()
            }
          }
        ],
        subject,
        htmlbody: html,
        textbody: text || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'Authorization': cleanAuth
        },
        body: JSON.stringify(payload)
      });

      const resData = await response.json().catch(() => null);

      if (response.ok || response.status === 200 || response.status === 201) {
        return {
          success: true,
          provider: 'zeptomail_https',
          endpoint,
          requestId: resData?.request_id || resData?.data?.[0]?.message || 'ok'
        };
      }

      const errMsg = resData?.error?.message || resData?.message || `HTTP ${response.status}`;
      lastError = new Error(`ZeptoMail HTTPS error (${endpoint}): ${errMsg}`);

      // If 401 on .in, continue to .com; otherwise stop
      if (response.status === 401 && endpoint.includes('.in')) {
        continue;
      }
      break;
    } catch (fetchErr) {
      lastError = fetchErr;
    }
  }

  throw lastError || new Error('ZeptoMail HTTPS request failed.');
}

/**
- Resolves the active SMTP configuration from either Database (Config)
- or environment variables as fallback.
 */
export const getActiveSmtpConfig = async () => {
  try {
    const config = await Config.findOne({ key: 'app' });
    const dbSmtp = config?.smtpConfig;

    if (dbSmtp && dbSmtp.host && dbSmtp.user) {
      return {
        host: dbSmtp.host.trim(),
        port: Number(dbSmtp.port) || 587,
        secure: Boolean(dbSmtp.secure),
        user: dbSmtp.user.trim(),
        pass: String(dbSmtp.pass || '').replace(/^["']|["']$/g, '').trim(),
        from: resolveFromAddress(dbSmtp)
      };
    }
  } catch (err) {
    console.error('Error fetching db smtpConfig:', err);
  }

  // Fallback to environment variables
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    const isSecure = process.env.SMTP_SECURE === 'true' || process.env.SMTP_PORT === '465';
    const envPass = String(process.env.SMTP_PASS || '').replace(/^["']|["']$/g, '').trim();
    const envCfg = {
      host: process.env.SMTP_HOST.trim(),
      port: Number(process.env.SMTP_PORT) || (isSecure ? 465 : 587),
      secure: isSecure,
      user: process.env.SMTP_USER.trim(),
      pass: envPass
    };
    return {
      ...envCfg,
      from: resolveFromAddress(envCfg)
    };
  }

  return null;
};

/**
- Creates and returns a Nodemailer transporter (dynamic import).
 */
export const createSmtpTransporter = async (smtpConfig) => {
  if (!smtpConfig || !smtpConfig.host || !smtpConfig.user) {
    throw new Error('SMTP is not configured. Please set up SMTP credentials in Admin Settings or server environment.');
  }

  let nodemailer;
  try {
    const mod = await import('nodemailer');
    nodemailer = mod.default || mod;
  } catch {
    throw new Error('Nodemailer is not installed. Please use ZeptoMail HTTPS API for sending emails.');
  }

  const transportOpts = {
    host: smtpConfig.host,
    port: Number(smtpConfig.port) || (smtpConfig.secure ? 465 : 587),
    secure: Boolean(smtpConfig.secure),
    auth: {
      user: smtpConfig.user,
      pass: String(smtpConfig.pass || '').replace(/^["']|["']$/g, '').trim()
    },
    // Reasonable timeouts
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  };

  // If using port 587 with STARTTLS
  if (!transportOpts.secure && transportOpts.port === 587) {
    transportOpts.tls = {
      rejectUnauthorized: false
    };
  }

  return nodemailer.createTransport(transportOpts);
};

/**
- Master email dispatch helper.
1. Prioritizes Zoho ZeptoMail HTTPS REST API (Port 443 — works instantly through VPS firewalls).
- Falls back to Nodemailer SMTP only if no HTTPS API key is available.
 */
export const sendEmail = async ({ toEmail, toName = '', subject, html, text }) => {
  // 1. Try ZeptoMail HTTPS REST API
  const zeptoKey = getZeptoMailApiKey();
  if (zeptoKey) {
    try {
      return await sendEmailViaZeptoMail({ toEmail, toName, subject, html, text, apiKey: zeptoKey });
    } catch (err) {
      console.warn('[EmailService] ZeptoMail HTTPS request error:', err.message);
      // If no SMTP configured, throw error
      const smtpConfig = await getActiveSmtpConfig();
      if (!smtpConfig || !smtpConfig.host) {
        throw err;
      }
    }
  }

  // 2. Fallback to standard SMTP
  const smtpConfig = await getActiveSmtpConfig();
  if (!smtpConfig) {
    throw new Error('Email service is not configured. Please set ZEPTOMAIL_API_KEY in your server environment.');
  }

  const transporter = await createSmtpTransporter(smtpConfig);
  const fromAddress = resolveFromAddress(smtpConfig);

  return transporter.sendMail({
    from: fromAddress,
    to: toEmail,
    subject,
    text,
    html
  });
};

/**
- Sends a password or PIN reset OTP verification email.
- Structured to match BookMyShow's OTP pattern so Gmail natively extracts the code
- and renders the "Code requested" card with the one-tap [Copy code] button.
 */
export const sendPasswordResetOtpEmail = async ({ toEmail, userName, otpCode, minutesValid = 10, isPin = false }) => {
  const cleanOtp = String(otpCode).replace(/\s+/g, '').trim(); // Ensures clean digits for Gmail parser
  const credType = isPin ? '4-digit PIN' : 'password';
  const credTitle = isPin ? 'PIN' : 'Password';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${cleanOtp} is your MyDeepwork OTP</title>
  <script type="application/ld+json">
  {
    "@context": "http://schema.org",
    "@type": "EmailMessage",
    "description": "MyDeepwork OTP Verification Code: ${cleanOtp}"
  }
  </script>
</head>
<body style="margin: 0; padding: 24px; background-color: #0b0f12; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f0f3f6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background-color: #161b22; border-radius: 16px; border: 1px solid #30363d; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
    <!-- Header Banner -->
    <tr>
      <td style="padding: 24px 32px 18px; border-bottom: 1px solid #21262d; background-color: #12171f; text-align: center;">
        <span style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff;">
          My<span style="color: #2ea043;">Deepwork</span>
        </span>
      </td>
    </tr>
    
    <!-- Body Content -->
    <tr>
      <td style="padding: 32px 32px 24px; text-align: center;">
        <!-- Exact BookMyShow trigger phrase -->
        <p style="margin: 0 0 20px; font-size: 16px; font-weight: 500; line-height: 1.5; color: #f0f3f6; text-align: center;">
          Please enter this 6 digit OTP to continue on MyDeepwork :
        </p>

        <!-- Standalone Clean OTP Box (BookMyShow pattern: light background + dark text, ONLY digits inside, normal spacing) -->
        <div style="text-align: center; margin: 0 auto 24px;">
          <div style="display: inline-block; background-color: #eef2f6; border: 1px solid #cbd5e1; border-radius: 6px; padding: 14px 44px; text-align: center; box-shadow: 0 2px 8px rgba(0,0,0,0.2);">
            <span style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace; font-size: 32px; font-weight: 700; color: #000000; letter-spacing: 2px;">${cleanOtp}</span>
          </div>
        </div>

        <p style="margin: 0 0 14px; font-size: 13.5px; line-height: 1.5; color: #8b949e; text-align: center;">
          ⏱️ This code is valid for <strong>${minutesValid} minutes</strong>. For your security, never share this code with anyone.
        </p>
        
        <p style="margin: 20px 0 0; font-size: 12px; line-height: 1.5; color: #6e7681; border-top: 1px solid #21262d; padding-top: 16px; text-align: center;">
          If you did not request this ${credType} reset, you can safely disregard this email. Your account remains secure.
        </p>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="padding: 16px 32px 24px; text-align: center; font-size: 11.5px; color: #484f58; background-color: #0d1117;">
        MyDeepwork · Digital Personal & Team Workspace · Secure Login
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = `
${cleanOtp} is your MyDeepwork OTP

Please enter this 6 digit OTP to continue on MyDeepwork :

${cleanOtp}

This code is valid for ${minutesValid} minutes.
For your security, never share this code with anyone.

If you did not request this ${credType} reset, you can safely disregard this email.

—
MyDeepwork Team
  `.trim();

  return sendEmail({
    toEmail,
    toName: userName,
    subject: `${cleanOtp} is your MyDeepwork OTP`,
    text,
    html
  });
};

/**
- Sends an email address verification OTP email.
- Structured to match BookMyShow's OTP pattern so Gmail natively extracts the code
- and renders the "Code requested" card with the one-tap [Copy code] button.
 */
export const sendEmailVerificationOtpEmail = async ({ toEmail, userName, otpCode, minutesValid = 10 }) => {
  const cleanOtp = String(otpCode).replace(/\s+/g, '').trim(); // Ensures clean digits for Gmail parser

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${cleanOtp} is your MyDeepwork OTP</title>
  <script type="application/ld+json">
  {
    "@context": "http://schema.org",
    "@type": "EmailMessage",
    "description": "MyDeepwork OTP Verification Code: ${cleanOtp}"
  }
  </script>
</head>
<body style="margin: 0; padding: 24px; background-color: #0b0f12; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f0f3f6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background-color: #161b22; border-radius: 16px; border: 1px solid #30363d; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
    <!-- Header Banner -->
    <tr>
      <td style="padding: 24px 32px 18px; border-bottom: 1px solid #21262d; background-color: #12171f; text-align: center;">
        <span style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff;">
          My<span style="color: #2ea043;">Deepwork</span>
        </span>
      </td>
    </tr>

    <!-- Body Content -->
    <tr>
      <td style="padding: 32px 32px 24px; text-align: center;">
        <!-- Exact BookMyShow trigger phrase -->
        <p style="margin: 0 0 20px; font-size: 16px; font-weight: 500; line-height: 1.5; color: #f0f3f6; text-align: center;">
          Please enter this 6 digit OTP to continue on MyDeepwork :
        </p>

        <!-- Standalone Clean OTP Box (BookMyShow pattern: light background + dark text, ONLY digits inside, normal spacing) -->
        <div style="text-align: center; margin: 0 auto 24px;">
          <div style="display: inline-block; background-color: #eef2f6; border: 1px solid #cbd5e1; border-radius: 6px; padding: 14px 44px; text-align: center; box-shadow: 0 2px 8px rgba(0,0,0,0.2);">
            <span style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace; font-size: 32px; font-weight: 700; color: #000000; letter-spacing: 2px;">${cleanOtp}</span>
          </div>
        </div>

        <p style="margin: 0 0 14px; font-size: 13.5px; line-height: 1.5; color: #8b949e; text-align: center;">
          ⏱️ This code is valid for <strong>${minutesValid} minutes</strong>. For your security, never share this code with anyone.
        </p>
        <p style="margin: 20px 0 0; font-size: 12px; line-height: 1.5; color: #6e7681; border-top: 1px solid #21262d; padding-top: 16px; text-align: center;">
          If you did not make this request, you can safely ignore this email.
        </p>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="padding: 16px 32px 24px; text-align: center; font-size: 11.5px; color: #484f58; background-color: #0d1117;">
        MyDeepwork · Digital Personal & Team Workspace · Email Verification
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = `
${cleanOtp} is your MyDeepwork OTP

Please enter this 6 digit OTP to continue on MyDeepwork :

${cleanOtp}

This code is valid for ${minutesValid} minutes.
For your security, never share this code with anyone.

If you did not request this, you can safely ignore this email.

—
MyDeepwork Team
  `.trim();

  return sendEmail({
    toEmail,
    toName: userName,
    subject: `${cleanOtp} is your MyDeepwork OTP`,
    text,
    html
  });
};

/**
- Tests an email connection (via ZeptoMail HTTPS API or fallback SMTP).
 */
export const testSmtpConnection = async (customConfig, testRecipient) => {
  const zeptoKey = customConfig?.pass && (customConfig.pass.includes('Zoho-enczapikey') || customConfig.host?.includes('zeptomail'))
    ? customConfig.pass
    : getZeptoMailApiKey();

  if (zeptoKey) {
    const to = testRecipient && testRecipient.trim() ? testRecipient.trim() : 'hello@wowos.in';
    await sendEmailViaZeptoMail({
      toEmail: to,
      toName: 'MyDeepwork Administrator',
      subject: 'MyDeepwork - ZeptoMail HTTPS API Test',
      text: 'Congratulations! Your Zoho ZeptoMail HTTPS API email delivery is operating correctly on Port 443.',
      html: `
        <div style="font-family: sans-serif; padding: 24px; background: #0b0f12; color: #ffffff; border-radius: 12px; max-width: 500px;">
          <h2 style="color: #2ea043; margin-top: 0;">ZeptoMail HTTPS Test Successful</h2>
          <p style="color: #8b949e; line-height: 1.5;">Your MyDeepwork mail delivery is operating directly over HTTPS (Port 443 via ZeptoMail API). No SMTP port blocking on your VPS will affect email delivery.</p>
          <div style="font-size: 12px; color: #484f58; margin-top: 20px;">Sent at: ${new Date().toLocaleString('en-IN')}</div>
        </div>
      `,
      apiKey: zeptoKey
    });

    return { success: true, message: 'ZeptoMail HTTPS email delivery verified successfully (Port 443).' };
  }

  const config = customConfig && customConfig.host
    ? customConfig
    : await getActiveSmtpConfig();

  if (!config || !config.host || !config.user) {
    throw new Error('Email credentials are required to test.');
  }

  const transporter = await createSmtpTransporter(config);
  await transporter.verify();

  if (testRecipient && testRecipient.trim()) {
    const to = testRecipient.trim();
    const fromAddress = resolveFromAddress(config);
    await transporter.sendMail({
      from: fromAddress,
      to,
      subject: 'MyDeepwork - SMTP Test Email',
      text: 'Congratulations! Your SMTP configuration is working correctly and ready to send OTP verification emails.',
      html: `
        <div style="font-family: sans-serif; padding: 24px; background: #0b0f12; color: #ffffff; border-radius: 12px; max-width: 500px;">
          <h2 style="color: #2ea043; margin-top: 0;">SMTP Test Successful</h2>
          <p style="color: #8b949e; line-height: 1.5;">Your MyDeepwork SMTP mail delivery is configured and verified successfully. OTP reset emails will be sent through this server.</p>
          <div style="font-size: 12px; color: #484f58; margin-top: 20px;">Sent at: ${new Date().toLocaleString('en-IN')}</div>
        </div>
      `
    });
  }

  return { success: true, message: 'SMTP connection verified successfully.' };
};

/**
- Sends an email notification when an administrator accepts a PIN or password reset request.
 */
export const sendResetRequestAcceptedEmail = async ({ toEmail, userName, type = 'pin', newCred, loginUrl }) => {
  const isPin = type === 'pin';
  const credTitle = isPin ? '4-Digit PIN' : 'Password';
  const resolvedLoginUrl = loginUrl || process.env.APP_URL || 'https://mydeepwork.in/login';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your MyDeepwork ${credTitle} Has Been Reset</title>
</head>
<body style="margin: 0; padding: 24px; background-color: #0b0f12; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f0f3f6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background-color: #161b22; border-radius: 16px; border: 1px solid #30363d; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
    <!-- Header -->
    <tr>
      <td style="padding: 28px 32px 20px; border-bottom: 1px solid #21262d;">
        <span style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff;">
          My<span style="color: #2ea043;">Deepwork</span>
        </span>
      </td>
    </tr>
    
    <!-- Body Content -->
    <tr>
      <td style="padding: 28px 32px;">
        <h1 style="margin: 0 0 14px; font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: -0.01em;">
          Your ${credTitle} Has Been Reset
        </h1>
        <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.6; color: #8b949e;">
          Hello <strong style="color: #f0f3f6;">${userName || 'there'}</strong>,<br>
          An administrator has approved your ${credTitle.toLowerCase()} reset request. Your account has been updated with your new ${isPin ? '4-digit PIN' : 'password'}:
        </p>

        <!-- Credential Box -->
        <div style="background-color: #0d1117; border: 1.5px solid #2ea043; border-radius: 12px; padding: 20px 24px; text-align: center; margin: 24px 0;">
          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #8b949e; margin-bottom: 8px;">
            Your New ${credTitle}
          </div>
          <div style="font-family: 'SF Mono', Consolas, 'Liberation Mono', Menlo, Courier, monospace; font-size: ${isPin ? '36px' : '22px'}; font-weight: 800; letter-spacing: ${isPin ? '10px' : '2px'}; color: #2ea043; padding-left: ${isPin ? '10px' : '0'};">
            ${newCred}
          </div>
        </div>

        <div style="text-align: center; margin: 28px 0 16px;">
          <a href="${resolvedLoginUrl}" style="background-color: #238636; color: #ffffff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 14px; display: inline-block;">
            Sign In to MyDeepwork
          </a>
        </div>

        <p style="margin: 20px 0 0; font-size: 12.5px; line-height: 1.5; color: #6e7681; border-top: 1px solid #21262d; padding-top: 16px;">
          For security, keep this ${credTitle.toLowerCase()} confidential. If you did not request this reset, please contact your administrator immediately.
        </p>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="padding: 16px 32px 24px; text-align: center; font-size: 11.5px; color: #484f58;">
        MyDeepwork · Digital Personal & Team Workspace · Secure Login
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = `
MyDeepwork - Your ${credTitle} Has Been Reset

Hello ${userName || 'there'},

An administrator has approved your ${credTitle.toLowerCase()} reset request.
Your new ${credTitle} is:

    ${newCred}

You can sign in now at: ${resolvedLoginUrl}

For security, keep this credential safe. If you did not request this reset, please contact your administrator immediately.

—
MyDeepwork Team
  `.trim();

  return sendEmail({
    toEmail,
    toName: userName,
    subject: `Your MyDeepwork ${credTitle} Has Been Reset`,
    text,
    html
  });
};

/**
- Sends an email notification when an administrator declines a reset request.
 */
export const sendResetRequestDeclinedEmail = async ({ toEmail, userName, type = 'pin', adminNote }) => {
  const credTitle = type === 'pin' ? '4-Digit PIN' : 'Password';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Update on Your MyDeepwork ${credTitle} Reset Request</title>
</head>
<body style="margin: 0; padding: 24px; background-color: #0b0f12; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f0f3f6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 520px; margin: 0 auto; background-color: #161b22; border-radius: 16px; border: 1px solid #30363d; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5);">
    <!-- Header -->
    <tr>
      <td style="padding: 28px 32px 20px; border-bottom: 1px solid #21262d;">
        <span style="font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff;">
          My<span style="color: #2ea043;">Deepwork</span>
        </span>
      </td>
    </tr>
    
    <!-- Body Content -->
    <tr>
      <td style="padding: 28px 32px;">
        <h1 style="margin: 0 0 14px; font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: -0.01em;">
          Update on Your Reset Request
        </h1>
        <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #8b949e;">
          Hello <strong style="color: #f0f3f6;">${userName || 'there'}</strong>,<br>
          Your request to reset your MyDeepwork ${credTitle.toLowerCase()} was reviewed by an administrator and could not be approved at this time.
        </p>

        ${adminNote ? `
        <div style="background-color: #0d1117; border-left: 3px solid #d29922; border-radius: 6px; padding: 14px 18px; margin: 20px 0;">
          <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; color: #d29922; margin-bottom: 4px;">
            Note from Administrator
          </div>
          <div style="font-size: 14px; color: #c9d1d9; line-height: 1.5;">
            “${adminNote}”
          </div>
        </div>
        ` : ''}

        <p style="margin: 16px 0 0; font-size: 13.5px; line-height: 1.5; color: #8b949e;">
          If you believe this is an error or still need access to your account, please contact your administrator directly.
        </p>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="padding: 16px 32px 24px; text-align: center; font-size: 11.5px; color: #484f58;">
        MyDeepwork · Digital Personal & Team Workspace
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = `
MyDeepwork - Update on Your Reset Request

Hello ${userName || 'there'},

Your request to reset your MyDeepwork ${credTitle.toLowerCase()} was reviewed by an administrator and could not be approved at this time.

${adminNote ? `Note from Administrator: "${adminNote}"\n` : ''}
If you believe this is an error, please contact your administrator directly.

—
MyDeepwork Team
  `.trim();

  return sendEmail({
    toEmail,
    toName: userName,
    subject: `Update on Your MyDeepwork ${credTitle} Reset Request`,
    text,
    html
  });
};