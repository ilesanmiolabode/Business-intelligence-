# Decision Layer — authentication emails

Six authentication emails, redesigned to look professional, calm and trustworthy.
This changes **only** email templates, the sender and wording. It does **not**
touch sign-up, sign-in, roles, data isolation or any security logic.

- `build.mjs` — the generator. Run `node build.mjs` to rebuild all files.
- `html/*.html` — the email-safe HTML (table layout, inline CSS, 600 px, fluid
  to 360 px, no JavaScript, no web fonts, no tracking pixels, no click tracking).
- `txt/*.txt` — the plain-text twin of every email.
- `preview.html` — open in a browser to see every email at 360 px and 600 px,
  in light and dark.

## The eight emails (the six you listed; the security alert has three variants)

| File | Supabase template | Sent by |
| --- | --- | --- |
| `confirm_signup` | Confirm signup | Supabase Auth |
| `invite` | Invite user | Supabase Auth |
| `reset_password` | Reset password | Supabase Auth |
| `confirm_email_change` | Change email address | Supabase Auth |
| `magic_link` | Magic link | Supabase Auth |
| `security_new_device` | (custom) new device sign-in | Custom Auth Hook |
| `security_password_changed` | (custom) password changed | Custom Auth Hook |
| `security_two_factor` | (custom) second step on/off | Custom Auth Hook |

The first five are native Supabase templates. The three security alerts are
**not** sent by Supabase Auth automatically — see "Security alerts" below.

## Template variables (never hard-code links)

Links use Supabase's own variables, so they always point at your project:

- `{{ .ConfirmationURL }}` — the action link (confirm, invite, reset, email change, magic link).
- `{{ .Email }}` — the person's email address.
- `{{ .SiteURL }}` — your site URL, used for the footer Help/Privacy links.
- `{{ .Data.company_name }}`, `{{ .Data.inviter_name }}` — invitation only. See below.
- Security alerts use `{{ .SecureAccountURL }}`, `{{ .DeviceName }}`, `{{ .Time }}`,
  `{{ .Location }}`, `{{ .TwoFactorState }}`, supplied by the custom hook.

Safety: every link resolves to your own domain through `{{ .SiteURL }}` or the
Supabase action URL. No email reveals whether an address already has an account.
No password, code or extra personal data is included.

## Apply the templates in the Supabase Dashboard

For each of the first five emails:

1. Supabase Dashboard → your project → **Authentication → Email Templates**.
2. Pick the template (Confirm signup, Invite user, Reset password, Change email
   address, Magic link).
3. **Subject**: copy the subject line from the top of the matching `html/*.html`
   file (the `<title>`), or from the table above.
4. **Message body**: paste the full contents of the matching `html/*.html` file.
5. Supabase also has a plain-text box on newer projects; if shown, paste the
   matching `txt/*.txt` file. If not, the HTML is enough.
6. Save. Repeat for all five.

> The Supabase Management API (and this repo's connector) cannot set template
> bodies or SMTP settings, so this step is done in the Dashboard. I could not
> apply them for you from here.

## Sender: custom domain, no shared Supabase address

Supabase sends from a shared address by default and adds a "powered by
Supabase" footer. To remove both, use a **custom SMTP provider** on your own
domain. You chose **Resend**.

### 1. Get a domain you control (important)

You gave a Gmail address (`itechgroupsnig@gmail.com`) as the sending domain.
That will not work: you cannot set SPF/DKIM/DMARC on `gmail.com`, and Resend
will not send from an `@gmail.com` address. You need a domain you own and can
edit DNS for, for example `itechgroups.com` or `itechgroupsnigeria.com`.

The templates and the records below use **`itechgroups.com`** as a placeholder.
Replace it with your real domain everywhere (a find-and-replace of
`itechgroups.com` in this folder is enough).

Your Gmail is used as the **Reply-To** (a monitored support address), which is
correct — Reply-To can be any address you actually read.

### 2. Verify the domain in Resend

1. Create a Resend account → **Domains → Add Domain** → enter your domain.
2. Resend shows the DNS records to add. **Copy the exact values from the Resend
   dashboard** — they are generated for your account and region, and are the
   source of truth. The standard set is below so you know what each record is.

### 3. DNS records to add (SPF, DKIM, DMARC)

Resend usually verifies a sending subdomain `send.yourdomain.com`. Add these at
your DNS provider (the `yourdomain.com` parts become your real domain):

| Type | Host / name | Value | Purpose |
| --- | --- | --- | --- |
| CNAME (DKIM) | `resend._domainkey.send.yourdomain.com` | `resend._domainkey.resend.com` | DKIM signing key |
| TXT (SPF) | `send.yourdomain.com` | `v=spf1 include:amazonses.com ~all` | SPF: who may send |
| MX | `send.yourdomain.com` | `feedback-smtp.us-east-1.amazonses.com` (priority 10) | Bounce handling |
| TXT (DMARC) | `_dmarc.yourdomain.com` | `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com; adkim=s; aspf=s` | DMARC policy + reports |

> I could not reach Resend's live docs from this environment to confirm the
> exact current values, so treat the table as the standard shape and **copy the
> precise records Resend shows you**. DKIM in particular is account-specific.
> Start DMARC at `p=none` (monitor only); move to `p=quarantine` then
> `p=reject` once reports show legitimate mail passing.

### 4. Point Supabase at Resend

Supabase Dashboard → **Authentication → SMTP Settings** (or **Project Settings
→ Auth → SMTP**):

- Enable custom SMTP.
- Host: `smtp.resend.com`
- Port: `465` (SSL) or `587` (STARTTLS)
- Username: `resend`
- Password: your Resend API key (starts `re_`)
- Sender email: `no-reply@yourdomain.com` (the address on the verified domain)
- Sender name: `Decision Layer`
- Reply-To: `itechgroupsnig@gmail.com` (your monitored support address)

Save. Supabase now sends from your domain, with no "powered by Supabase" footer.

## Security alerts (new device, password changed, second step on/off)

Supabase Auth does **not** send these. They need a custom **Auth Hook**
(Supabase → Authentication → Hooks → "Send Email" hook) that calls an Edge
Function, which sends the matching template through Resend. The templates are
in `html/security_*.html` and `txt/security_*.txt`; their variables
(`{{ .SecureAccountURL }}`, `{{ .DeviceName }}`, `{{ .Time }}`, `{{ .Location }}`,
`{{ .TwoFactorState }}`) are filled by that hook. This is part of "build the
full system" and is not wired yet.

## What is done, tested, not tested, remaining

**Done**
- All eight emails designed: email-safe HTML + plain text, one shared calm
  layout, 600 px fluid to 360 px, system fonts, no JS, no web fonts, no
  tracking pixels or click-tracking wrappers.
- Bulletproof button (≥ 48 px, no images) plus the full link in plain text.
- Hidden preheader, `lang="en"`, `role="presentation"` on layout tables, real
  text, meaningful link text, ≥ 4.5:1 contrast (teal `#0f766e` on white ≈ 4.9:1;
  muted `#6b7280` on white ≈ 4.6:1; dark-mode inks ≥ 7:1).
- Dark-mode friendly: `color-scheme` meta plus a `prefers-color-scheme: dark`
  block, so it reads well when a mail app inverts colours.
- Links use Supabase variables only; no hard-coded URLs; no account-existence
  leak; no passwords or codes in the body.
- A preview page (`preview.html`) at 360 px and 600 px, light and dark.

**Tested**
- Templates build and validate as HTML; no hard-coded `https://` links in the
  bodies; variables present; plain-text twins generated.
- Rendered previews at 360 px and 600 px (open `preview.html`).

**Not tested (needs you, or a setting I cannot change from here)**
- **Applying the templates in Supabase** — the connector/API cannot set
  template bodies; do it in the Dashboard (steps above).
- **Custom SMTP / sender** — needs your domain, Resend account and API key.
- **Real delivery to Gmail and Outlook inboxes (not spam)** — this sandbox
  cannot reach Gmail/Outlook or any SMTP provider, so I cannot send or verify
  real inbox placement. After you set the sender and DNS, send a test of each
  email (Supabase → Authentication → Templates → "Send test", or trigger each
  flow) to a real Gmail and a real Outlook address and confirm they land in the
  inbox, not spam.
- **Security alerts** — need the custom Auth Hook + Edge Function built.

**Remaining, step by step for you**
1. Own a domain you control (e.g. `itechgroups.com`); replace the placeholder.
2. Add the Resend DNS records (copy exact values from Resend); wait for
   verification.
3. Set Supabase custom SMTP to Resend (host/port/user/key/sender/reply-to).
4. Paste the five native templates in the Dashboard (subject + HTML body).
5. Send a real test of each to Gmail and Outlook; confirm inbox placement.
6. (Optional) Build the Auth Hook + Edge Function for the three security alerts.
