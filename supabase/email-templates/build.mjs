/**
 * Generates the Decision Layer authentication emails.
 *
 * Each email is email-safe HTML (table layout, inline CSS, 600 px, fluid to
 * 360 px, no JavaScript, no web fonts, no tracking pixels) plus a plain-text
 * version. Links use Supabase's own template variables, never hard-coded URLs.
 *
 * Run: node supabase/email-templates/build.mjs
 * Output: supabase/email-templates/html/*.html and .../txt/*.txt
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
mkdirSync(join(here, 'html'), { recursive: true })
mkdirSync(join(here, 'txt'), { recursive: true })

// One accent colour, taken from the app's brand teal.
const ACCENT = '#0f766e'
// A lighter teal for dark mode, so the button text keeps 4.5:1 contrast.
const ACCENT_DARK = '#0f766e'
const ACCENT_TEXT_DARK = '#ffffff'
const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
// Replace with your real domain once you own it and can set its DNS.
const DOMAIN = 'itechgroups.com'
const POSTAL =
  'ITECH GROUPS NIGERIA, Opposite Poly Hospital, GRA, Lokoja, Kogi State, Nigeria.'
const REPLY_TO = 'itechgroupsnig@gmail.com'

/**
 * The shared layout. Every email uses the same calm, premium frame:
 * a white card on a light neutral background, one accent, generous spacing,
 * a wordmark, a bulletproof button, the link in plain text, a safety note,
 * a security line, and a footer.
 */
function render(o) {
  const url = o.url
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${o.subject}</title>
<!--[if mso]>
<xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml>
<![endif]-->
<style>
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  html, body { margin: 0 !important; padding: 0 !important; height: 100% !important; width: 100% !important; }
  * { -ms-text-size-adjust: 100%; -webkit-text-size-adjust: 100%; }
  table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; border-collapse: collapse !important; }
  a { text-decoration: none; }
  .preheader { display: none !important; visibility: hidden; opacity: 0; color: transparent; height: 0; width: 0; max-height: 0; max-width: 0; overflow: hidden; mso-hide: all; font-size: 1px; line-height: 1px; }
  @media (prefers-color-scheme: dark) {
    .bg { background-color: #0b1220 !important; }
    .card { background-color: #111827 !important; }
    .ink { color: #e5e7eb !important; }
    .muted { color: #9ca3af !important; }
    .rule { border-color: #1f2937 !important; }
    .btn a { background-color: ${ACCENT_DARK} !important; color: ${ACCENT_TEXT_DARK} !important; }
    .link { color: ${ACCENT_DARK} !important; }
  }
</style>
</head>
<body class="bg" style="margin:0; padding:0; background-color:#f4f5f7; font-family:${FONT}; color:#1f2937;">
<span class="preheader">${o.preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bg" style="background-color:#f4f5f7;">
<tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="card" style="width:100%; max-width:600px; background-color:#ffffff; border-radius:12px; border:1px solid #e5e7eb; overflow:hidden;">
    <!-- wordmark -->
    <tr><td style="padding:28px 32px 8px 32px;">
      <div style="font-family:${FONT}; font-size:20px; font-weight:700; letter-spacing:-0.01em; color:${ACCENT};" class="ink">Decision Layer</div>
    </td></tr>
    <!-- heading -->
    <tr><td style="padding:8px 32px 0 32px;">
      <h1 class="ink" style="margin:0; font-family:${FONT}; font-size:24px; line-height:1.25; font-weight:700; color:#111827;">${o.heading}</h1>
    </td></tr>
    <!-- intro + paragraphs -->
    <tr><td style="padding:16px 32px 0 32px;">
      <p class="ink" style="margin:0 0 14px 0; font-family:${FONT}; font-size:16px; line-height:1.6; color:#374151;">${o.intro}</p>
      ${(o.paragraphs || []).map((p) => `<p class="ink" style="margin:0 0 14px 0; font-family:${FONT}; font-size:16px; line-height:1.6; color:#374151;">${p}</p>`).join('\n      ')}
    </td></tr>
    <!-- bulletproof button -->
    <tr><td style="padding:8px 32px 0 32px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="btn" style="border-collapse:separate;">
        <tr>
          <td align="center" bgcolor="${ACCENT}" style="border-radius:8px;">
            <a href="${url}" target="_blank" rel="noopener" style="display:inline-block; padding:15px 30px; min-height:48px; box-sizing:border-box; font-family:${FONT}; font-size:16px; font-weight:600; color:#ffffff; background-color:${ACCENT}; border-radius:8px; text-decoration:none;">${o.button}</a>
          </td>
        </tr>
      </table>
    </td></tr>
    <!-- link in plain text, for people whose button fails -->
    <tr><td style="padding:18px 32px 0 32px;">
      <p class="muted" style="margin:0 0 6px 0; font-family:${FONT}; font-size:13px; line-height:1.5; color:#6b7280;">${o.underButtonLead}</p>
      <p style="margin:0; font-family:${FONT}; font-size:13px; line-height:1.5; word-break:break-all; word-wrap:break-word;"><a class="link" href="${url}" target="_blank" rel="noopener" style="color:${ACCENT}; text-decoration:underline;">${url}</a></p>
    </td></tr>
    <!-- safety note -->
    <tr><td style="padding:22px 32px 0 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="rule" style="border-top:1px solid #e5e7eb;">
        <tr><td style="padding:16px 0 0 0;">
          <p class="ink" style="margin:0; font-family:${FONT}; font-size:14px; line-height:1.55; color:#374151;"><strong style="color:#111827;">${o.safetyLead}</strong> ${o.safety}</p>
        </td></tr>
      </table>
    </td></tr>
    <!-- security line -->
    <tr><td style="padding:12px 32px 24px 32px;">
      <p class="muted" style="margin:0; font-family:${FONT}; font-size:13px; line-height:1.5; color:#6b7280;">We will never ask for your password or sign-in code by email.</p>
    </td></tr>
    <!-- footer -->
    <tr><td style="padding:20px 32px; background-color:#f9fafb;" class="card">
      <p class="muted" style="margin:0 0 8px 0; font-family:${FONT}; font-size:12px; line-height:1.5; color:#6b7280;">${o.reason}</p>
      <p class="muted" style="margin:0 0 8px 0; font-family:${FONT}; font-size:12px; line-height:1.5; color:#6b7280;">
        <a class="link" href="{{ .SiteURL }}/help" style="color:${ACCENT}; text-decoration:underline;">Help</a>
        &nbsp;·&nbsp;
        <a class="link" href="mailto:${REPLY_TO}" style="color:${ACCENT}; text-decoration:underline;">Contact</a>
        &nbsp;·&nbsp;
        <a class="link" href="{{ .SiteURL }}/privacy" style="color:${ACCENT}; text-decoration:underline;">Privacy</a>
      </p>
      <p class="muted" style="margin:0; font-family:${FONT}; font-size:12px; line-height:1.5; color:#6b7280;">Decision Layer · ${POSTAL}</p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`
}

/** The plain-text twin of each email. Same words, no formatting. */
function renderText(o) {
  const url = o.url
  const lines = [
    'Decision Layer',
    '',
    o.heading,
    '',
    o.intro,
    '',
    ...(o.paragraphs || []).flatMap((p) => [p, '']),
    `${o.button}:`,
    url,
    '',
    o.underButtonLead,
    url,
    '',
    `${o.safetyLead} ${o.safety}`,
    '',
    'We will never ask for your password or sign-in code by email.',
    '',
    o.reason,
    '',
    `Help: {{ .SiteURL }}/help`,
    `Contact: ${REPLY_TO}`,
    `Privacy: {{ .SiteURL }}/privacy`,
    '',
    `Decision Layer · ${POSTAL}`,
    '',
  ]
  return lines.join('\n')
}

const CONFIRM = '{{ .ConfirmationURL }}'
const EMAIL = '{{ .Email }}'

const emails = [
  {
    file: 'confirm_signup',
    subject: 'Confirm your email for Decision Layer',
    preheader: 'One click to finish setting up your account.',
    heading: 'Confirm your email address',
    intro:
      'Welcome to Decision Layer. Confirm that this is your email address to finish creating your account.',
    button: 'Confirm email address',
    url: CONFIRM,
    underButtonLead:
      'This link works once and expires in 24 hours. If the button does not work, copy this link into your browser:',
    safetyLead: 'Did not sign up?',
    safety: 'You can ignore this email. No account will be activated.',
    reason: 'You received this because someone used this email address to sign up.',
  },
  {
    file: 'invite',
    subject:
      "You're invited to join {{ if .Data.company_name }}{{ .Data.company_name }}{{ else }}your company{{ end }}",
    preheader: 'Accept your invitation to Decision Layer. The link works once and expires in 7 days.',
    heading:
      "You're invited to join {{ if .Data.company_name }}{{ .Data.company_name }}{{ else }}your company{{ end }}",
    intro:
      '{{ if .Data.inviter_name }}{{ .Data.inviter_name }}{{ else }}Someone{{ end }} invited you to join their company on Decision Layer.',
    paragraphs: [
      'Decision Layer helps a company find money it may be losing, agree what to do, and prove what comes back.',
    ],
    button: 'Accept invitation',
    url: CONFIRM,
    underButtonLead:
      'This link works once and expires in 7 days. If the button does not work, copy this link into your browser:',
    safetyLead: 'Did not expect this?',
    safety: 'You can ignore this email. No account will be created.',
    reason: 'You received this because someone invited this email address to join their company.',
  },
  {
    file: 'reset_password',
    subject: 'Reset your password for Decision Layer',
    preheader: 'Use the link below to set a new password. It works once and expires soon.',
    heading: 'Reset your password',
    intro: `We received a request to reset the password for ${EMAIL}. If this was you, choose a new password below.`,
    button: 'Choose a new password',
    url: CONFIRM,
    underButtonLead:
      'This link works once and expires in 1 hour. If the button does not work, copy this link into your browser:',
    safetyLead: 'Did not request this?',
    safety: 'You can ignore this email. Your password will stay the same.',
    reason:
      'You received this because someone asked to reset the password for this email address.',
  },
  {
    file: 'confirm_email_change',
    subject: 'Confirm your new email address for Decision Layer',
    preheader: 'One click to confirm your new email address.',
    heading: 'Confirm your new email address',
    intro: `We received a request to change the email address on your Decision Layer account to ${EMAIL}. Confirm below to finish.`,
    button: 'Confirm new email address',
    url: CONFIRM,
    underButtonLead:
      'This link works once and expires in 24 hours. If the button does not work, copy this link into your browser:',
    safetyLead: 'Did not request this?',
    safety: 'You can ignore this email. Your email address will stay the same.',
    reason:
      'You received this because someone asked to change the email address on this account.',
  },
  {
    file: 'magic_link',
    subject: 'Your sign-in link for Decision Layer',
    preheader: 'Use this link to sign in. It works once and expires soon.',
    heading: 'Sign in to Decision Layer',
    intro: `Use the link below to sign in as ${EMAIL}. You do not need a password.`,
    button: 'Sign in',
    url: CONFIRM,
    underButtonLead:
      'This link works once and expires in 1 hour. If the button does not work, copy this link into your browser:',
    safetyLead: 'Did not request this?',
    safety: 'You can ignore this email. No one can sign in without this link.',
    reason: 'You received this because someone asked to sign in with this email address.',
  },
]

// Security alerts are not sent by Supabase Auth automatically. They are sent by
// a custom Auth Hook (see README). Their variables are supplied by that hook.
const SECURITY_URL = '{{ .SecureAccountURL }}'
const security = [
  {
    file: 'security_new_device',
    subject: 'New sign-in to your Decision Layer account',
    preheader: 'A new device signed in. If this was not you, secure your account now.',
    heading: 'New sign-in to your account',
    intro:
      'A new device signed in to your Decision Layer account. Here are the details.',
    paragraphs: [
      'Device: {{ .DeviceName }}',
      'Time: {{ .Time }}',
      'Place (approximate): {{ .Location }}',
    ],
    button: 'This wasn\u2019t me',
    url: SECURITY_URL,
    underButtonLead:
      'If this was not you, use the button above to secure your account. If the button does not work, copy this link into your browser:',
    safetyLead: 'Was this you?',
    safety: 'You can ignore this email. No action is needed.',
    reason: 'You received this because a new device signed in to your Decision Layer account.',
  },
  {
    file: 'security_password_changed',
    subject: 'Your Decision Layer password was changed',
    preheader: 'Your password was changed. If this was not you, secure your account now.',
    heading: 'Your password was changed',
    intro:
      'The password for your Decision Layer account was changed. Here are the details.',
    paragraphs: ['Time: {{ .Time }}', 'Place (approximate): {{ .Location }}'],
    button: 'This wasn\u2019t me',
    url: SECURITY_URL,
    underButtonLead:
      'If this was not you, use the button above to secure your account. If the button does not work, copy this link into your browser:',
    safetyLead: 'Did you make this change?',
    safety: 'You can ignore this email. No action is needed.',
    reason: 'You received this because the password for your Decision Layer account was changed.',
  },
  {
    file: 'security_two_factor',
    subject: 'Second-step verification changed on your Decision Layer account',
    preheader: 'Second-step verification was turned on or off. If this was not you, secure your account.',
    heading: 'Second-step verification changed',
    intro:
      'Second-step verification on your Decision Layer account was turned {{ .TwoFactorState }}. Here are the details.',
    paragraphs: ['Time: {{ .Time }}', 'Place (approximate): {{ .Location }}'],
    button: 'This wasn\u2019t me',
    url: SECURITY_URL,
    underButtonLead:
      'If this was not you, use the button above to secure your account. If the button does not work, copy this link into your browser:',
    safetyLead: 'Did you make this change?',
    safety: 'You can ignore this email. No action is needed.',
    reason:
      'You received this because second-step verification on your Decision Layer account was changed.',
  },
]

let count = 0
for (const e of [...emails, ...security]) {
  const { file, ...data } = e
  writeFileSync(join(here, 'html', `${file}.html`), render(data))
  writeFileSync(join(here, 'txt', `${file}.txt`), renderText(data))
  count += 2
}
console.log(`Wrote ${count} files (${emails.length + security.length} emails, HTML + text).`)
