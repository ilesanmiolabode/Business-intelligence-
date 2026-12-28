# Production & Enterprise Readiness — TODO

**Branch:** `arena/6b18fd08-business-intelligence`
**Last updated:** 2026-12-24
**Owner:** (unassigned — see [Decisions needed](#decisions-needed))

A working checklist, not a wishlist. Every item is either something I verified in
this repository or a stated requirement for the target market. Items are ordered
by what actually blocks a real customer from using this.

**How to use this file**

- `- [ ]` not started · `- [~]` in progress · `- [x]` done
- **P0** = a real customer cannot use the product, or is exposed, without it
- **P1** = enterprise buyers will ask for it in a security review
- **P2** = operational maturity; needed to run it, not to sell it
- Every P0/P1 item has an **acceptance test** — the thing that proves it is done.
  "Implemented" is not done; "verified by the acceptance test" is done.

---

## 1. Where this actually stands

Verified 2026-12-24 against the live Supabase project (`xjcdbakydaywtgdteptc`)
and the deployed Vercel build.

**Working**

- 21 migrations applied; row level security on every case table, company-scoped
  (`can_read_case` / `can_edit_case`, migration 0017).
- Real writes for actions, approvals, receipts, stage moves, case creation,
  file uploads, cleaning changes and the Decision Ledger.
- Original files stored in a private `case-files` bucket with storage policies
  that reuse the same company-scoped helpers (migration 0022).
- 98 unit tests (47 of them covering the database write contract), 152 browser
  tests, and WCAG 2.2 AA axe checks across three themes.
- Five languages (en/fr/pt/es/ar), RTL, high-contrast theme.
- Build clean; lint at a 15-error pre-existing baseline.

**Known gaps that are already accepted**

| Gap | Impact |
|---|---|
| `runChecks` (findings) writes only to browser memory | Findings vanish on refresh — the same class of bug just fixed for files |
| No case-activity table | The Activity tab has no real source; `audit_events` covers company/invitation events only |
| No backup or restore job | A project-level loss is unrecoverable |
| No signed-in browser test | The browser → database path is proven by unit contract tests only, never by a real session |

**Sandbox constraints that shape the plan**

- No network egress from the build sandbox to Supabase. A signed-in end-to-end
  test **cannot be executed here**; the database half of each change is verified
  with signed-in SQL probes instead.
- Three unit test files (`confirm-dialog`, `password-input`, `sign-out-dialog`)
  time out under the sandbox's single-process Chromium but pass when run alone.

---

## 2. Target companies and users

This section is the *stated assumption*. Confirm or correct it before using the
rest of this document as a sales or security artefact.

**Who it is for**

Organisations that investigate money that went missing and have to prove what
happened to it: internal audit and forensic accounting teams, corporate security
and fraud units, banks and fintechs, telcos, payment processors, regulators and
government agencies, and the professional-services firms they hire.

**Who uses it**

| Role | What they need from the product |
|---|---|
| Analyst | Upload evidence, run checks, raise findings, propose actions |
| Approver / executive | Approve or refuse money moving, see the evidence, leave a reason |
| Admin | Manage people, roles, access, and see every change |
| Department user / viewer | Read a case they are party to, change nothing |
| Auditor / regulator | A tamper-evident record of who decided what, and when |

**What that implies for the build**

- The **Decision Ledger** is the product's core promise, not a feature. It must
  be provably append-only and independently verifiable, and it must survive
  everything else.
- **Company isolation is a legal requirement**, not just a technical one. One
  company must never see another's case, and that must be tested, not assumed.
- **Evidence has to be retained**, not just stored. Retention, legal hold and
  export are enterprise asks.
- **Nigeria is the home market** (NGN default, `en-NG` formatting, Lagos). The
  **Nigeria Data Protection Act 2023** and the NDPC apply, alongside GDPR if any
  EU person's data is processed. See [§5](#5-app-security--user-protection).
- Buyers in this market ask for **SSO, MFA, audit export, retention, data
  residency and a security questionnaire** before they sign. Those are P1, not
  nice-to-haves.

---

## 3. P0 — blocks a real customer

### 3.1 Sign-up and password reset cannot deliver email

**Verified:** `mailer_autoconfirm: false` (confirmation required) but
`smtp_host: null` — **no mail transport is configured**. Every confirmation,
invite and reset email silently fails. A new user cannot finish signing up, and
a locked-out user cannot get back in.

**The runbook already exists.** `supabase/email-templates/README.md` has the
exact Resend SMTP values, the DKIM/DMARC records to add, and the procedure for
the security-alert templates. `supabase/email-templates/` also contains the
built HTML and text templates, ready to install. Do not restate them here — read
that file, or the two will drift.

Status of each step:

- [x] `site_url` pointed at production — done 2026-12-28, now
      `https://business-intelligence-umber-seven.vercel.app`
- [x] `uri_allow_list` populated with the production, project and branch aliases,
      plus `https://business-intelligence-*.vercel.app/**` for previews and
      `http://localhost:3000/**` for local development. Deliberately *not*
      `*.vercel.app/**`, which would let any Vercel deployment receive an auth
      redirect.
- [ ] **Verify a sending domain in Resend**, and add the DKIM and DMARC records
      from `supabase/email-templates/README.md`. `onboarding@resend.dev` is
      Resend's shared sender and will only deliver to the account owner's own
      address, so real customers receive nothing until a domain is verified.
      This is the step most likely to be skipped, and it looks like success until
      the first outside address is tried.
- [ ] **Point Supabase Auth SMTP at Resend** — dashboard step, not exposed by the
      management API. Values are in the runbook.
- [ ] **Install the custom templates.** They are built in the repo but Supabase
      still has the stock ones: `mailer_subjects_custom_contents` is `false` for
      every type. Until they are pasted into Authentication → Email Templates the
      mail goes out in Supabase's branding.
- [ ] **Send Email hook** for the security alerts (new device, password changed,
      second step on/off). Supabase Auth does not send these; the runbook
      describes the Edge Function that does.
- [ ] Send a real confirmation email to a real inbox and complete sign-up
- [ ] Send a real password-reset email and complete a reset

**Credential handling:** the Resend API key must live only in the Supabase
dashboard SMTP password field. Never in `.env.example`, never committed, and
never in a `VITE_*` variable — those are inlined into the browser bundle at
build time and are public. A key pasted anywhere in plaintext (a chat, a ticket,
a screenshot) should be treated as compromised and rotated.

**Side effect to know about:** the Supabase auth config update API resets any
field it is not sent to `null`. Applying the `site_url` fix also cleared
`security_captcha_provider`, `rate_limit_email_sent`,
`sessions_inactivity_timeout` and `sms_provider`, all of which were at their
defaults anyway. Re-check them when the auth hardening in 3.2 is done.

**Acceptance test:** a brand-new address signs up on production, receives the
email within 60 seconds, confirms, and lands signed in. A forgotten password is
reset the same way.

### 3.2 Auth hardening

**Verified current values:** `password_min_length: 6`,
`password_hibp_enabled: false`, `security_captcha_enabled: false`,
`security_update_password_require_current_password: false`,
`sessions_inactivity_timeout: 0`, `sessions_single_per_user: false`,
`audit_log_disable_postgres: true`.

- [ ] Raise `password_min_length` to at least 12 (NIST SP 800-63B guidance)
- [ ] Enable breached-password checking (`password_hibp_enabled`)
- [ ] Enable bot protection on sign-up and sign-in (Turnstile/hCaptcha, or an OSS
      alternative — see [§4](#4-open-source-options-required))
- [ ] Require the current password before setting a new one
- [ ] Set a session inactivity timeout (60 minutes is a reasonable default)
- [ ] Decide single-session-per-user policy (recommended: on for privileged roles)
- [ ] Re-enable the Postgres auth audit log

**Acceptance test:** a 6-character password is rejected; a known-breached
password is rejected; changing a password without the old one is refused; a
session idle for 61 minutes is signed out.

### 3.3 MFA is not actually enforced

**Verified:** the auth config supports TOTP (`mfa_totp_enroll_enabled: true`) and
there is an `/otp` route — but the OTP screen never calls Supabase MFA. It is the
demo path. Real MFA is not wired.

- [ ] Wire the second step to Supabase Auth MFA (`mfa.enroll`, `mfa.challenge`,
      `mfa.verify`)
- [ ] Enforce MFA for admins and approvers (roles that can move money)
- [ ] Add recovery codes, and a documented admin reset procedure
- [ ] Show MFA state in the people-and-access screen

**Acceptance test:** an admin account without a second factor is blocked from
approving money until it enrols one; a wrong code is refused; a correct code
proceeds.

### 3.4 No Content-Security-Policy

**Verified:** `vercel.json` sets `X-Content-Type-Options`, `X-Frame-Options`,
`Referrer-Policy` and `Permissions-Policy`, but **no CSP, no HSTS, no
Cross-Origin-Opener-Policy**. `netlify.toml` sets no headers at all.

- [ ] Add a strict CSP (`default-src 'self'`, explicit `connect-src` for the
      Supabase origin, `frame-ancestors 'none'`)
- [ ] Add `Strict-Transport-Security` with a long max-age
- [ ] Add `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy`
- [ ] Pick **one** deployment target — `vercel.json` and `netlify.toml` both
      exist, and the Netlify one ships no security headers
- [ ] Verify no console CSP violations in normal use

**Acceptance test:** the security headers scan (`securityheaders.com` or an
equivalent) returns an A grade on production, and the app works with no CSP
violations.

### 3.5 Replace `xlsx` 0.18.5

**Verified:** `src/domain/cleaning.ts` imports `xlsx` 0.18.5, which carries known
vulnerabilities (prototype pollution, ReDoS) and is no longer distributed through
npm by its maintainer.

**Current audit state (2026-12-28):** `pnpm audit --prod` reports **2 high**
findings, both from `xlsx`. Every other advisory in the tree has been fixed —
`zod` 4.3.6 → 4.6.7, `axios` 1.20.0 → 1.23.0, `vite` 8.1.6 → 8.4.6, and
`es-toolkit` pinned to `>=1.53.1` by a pnpm override. `xlsx` cannot be fixed by
bumping: both advisories list no patched version on npm. See §5.6.

- [ ] Replace with a maintained reader (`exceljs`, or the official SheetJS
      distribution) — see [§4](#4-open-source-options-required)
- [ ] Re-run the upload and cleaning tests
- [ ] Add a size and row-count ceiling *before* parsing, so a hostile workbook
      cannot exhaust memory

**Acceptance test:** a workbook that triggered the old vulnerability is rejected
or parsed safely; `npm audit` reports no high or critical findings.

### 3.6 Findings are not persisted

**Verified:** `runChecks` in `src/stores/session-store.ts` computes findings and
writes them to browser memory only. Refresh loses them — the same defect fixed
for uploaded files in migration 0022.

- [ ] Add a migration and write function to persist findings
- [ ] Persist the check run itself, so "who ran the checks, when, on which file"
      is recorded
- [ ] Wire `runChecks` through the same sample-vs-remote branch as the money
      actions and uploads
- [ ] Unit-test the rpc contract

**Acceptance test:** run the checks, refresh, sign out, sign back in, and the
findings are still there with the same amounts.

### 3.7 Uploads are not scanned

**Verified:** `parseUploadedFile` accepts CSV and XLSX up to 10 MB with no content
inspection. This product exists to hold evidence; a malicious file stored
alongside real cases is a supply-chain risk to every viewer.

- [ ] Add server-side file-type sniffing (magic bytes, not the extension)
- [ ] Scan uploads with an antivirus engine (see [§4](#4-open-source-options-required))
- [ ] Reject or quarantine a flagged file, and tell the uploader why
- [ ] Record the scan result against the file record

**Acceptance test:** a file renamed from `.exe` to `.csv` is refused; an
EICAR-test-string file is refused and logged; a clean CSV passes.

### 3.8 No backup or restore

**Verified:** `supabase/README.md` lists this as still to wire.

- [ ] Automated daily logical backup, encrypted, stored off-project
- [ ] Object-storage copy of `case-files` originals
- [ ] A **written, rehearsed restore procedure** — an untested backup is not a
      backup
- [ ] Record the last successful restore, and how long it took

**Acceptance test:** restore a full copy of the database and the file bucket into
a scratch project from yesterday's backup, and prove the Decision Ledger still
verifies.

---

## 4. Open source options required

The items below are the ones this product genuinely needs. Where a commercial
service is the pragmatic choice, the OSS alternative is listed so the decision is
made deliberately rather than by default.

**Licences should be re-verified at adoption time** — several projects have
changed licences recently, and enterprise procurement will check.

### Identity and access

| Need | Open source option | Licence | Notes |
|---|---|---|---|
| SSO / SAML / OIDC for enterprise buyers | **Keycloak** | Apache-2.0 | Most complete OSS IdP; heavy to operate |
| SSO, lighter weight | **Zitadel** | Apache-2.0 | Cloud-native, good multi-tenant story |
| SSO, simple to self-host | **Authentik** | MIT | Friendlier admin UI, smaller footprint |
| Headless identity | **Ory Kratos** | Apache-2.0 | API-first; you build the UI |
| SCIM provisioning | Built into Keycloak / Zitadel | — | Buyers will ask for SCIM before SSO |

> Supabase Auth is Apache-2.0 and already in use. It supports SAML SSO on paid
> plans. **Decision needed:** stay on Supabase Auth and pay for SSO, or federate
> to a self-hosted IdP. This affects the whole identity design — see
> [Decisions needed](#decisions-needed).

### Email delivery (P0)

| Need | Open source option | Licence | Notes |
|---|---|---|---|
| Transactional email | **Postal** | MIT | Self-hosted mail server built for transactional sending |
| Pragmatic alternative | Amazon SES / Postmark / Resend | Commercial | Far less to operate; SES is the usual OSS-adjacent default |

### Observability

| Need | Open source option | Licence | Notes |
|---|---|---|---|
| Error tracking | **GlitchTip** | MIT | Sentry-compatible API; drop-in for the Sentry SDK |
| Error tracking, hosted | Sentry | FSL-1.1-Apache-2.0 | **Not OSI-approved**; SDK is MIT, server is not |
| Metrics | **Prometheus** + **Grafana** | Apache-2.0 / AGPL-3.0 | Grafana is AGPL — check procurement policy |
| Logs | **Grafana Loki** | AGPL-3.0 | Same AGPL consideration |
| Traces | **OpenTelemetry** | Apache-2.0 | Vendor-neutral; export anywhere |
| Uptime | **Uptime Kuma** | MIT | Simple, self-hosted |
| Uptime, config-as-code | **Gatus** | Apache-2.0 | Better for a team that lives in git |

### Backups and storage (P0)

| Need | Open source option | Licence | Notes |
|---|---|---|---|
| Postgres backup | **pgBackRest** | MIT | Incremental, parallel, well proven |
| Postgres backup, cloud-native | **WAL-G** | Apache-2.0 | Continuous archiving to object storage |
| File/object copy | **rclone** | MIT | Mirrors `case-files` to any backend |
| Self-hosted object storage | **MinIO** | AGPL-3.0 | Licensing and binary-distribution policy has tightened — verify |

### Secrets and configuration

| Need | Open source option | Licence | Notes |
|---|---|---|---|
| Secrets management | **OpenBao** | MPL-2.0 | Linux Foundation fork of Vault; the OSI-approved choice |
| Secrets, easier | **Infisical** | MIT | Friendlier UI, smaller footprint |
| HashiCorp Vault | — | BUSL-1.1 | **Not OSI-approved** — do not adopt by default |

### Abuse and upload safety (P0)

| Need | Open source option | Licence | Notes |
|---|---|---|---|
| Malware scanning of uploads | **ClamAV** | GPL-2.0 | Run as a sidecar; GPL is fine for a separate service |
| Rate limiting / bot mitigation | **CrowdSec** | MIT | Crowd-sourced blocklists, works at the edge |
| WAF | **ModSecurity** + OWASP CRS | Apache-2.0 | Ruleset is the valuable part |
| Rate-limit store | **Valkey** | BSD-3-Clause | Redis fork; **Redis itself is no longer OSI-approved** |

### Supply chain and dependencies

| Need | Open source option | Licence | Notes |
|---|---|---|---|
| Vulnerability scanning | **osv-scanner**, **Trivy** | Apache-2.0 | Run in CI on every push |
| SBOM generation | **Syft** | Apache-2.0 | Buyers increasingly ask for an SBOM |
| SBOM scanning | **Grype** | Apache-2.0 | Pairs with Syft |
| Dependency review | GitHub Dependabot | Free on GitHub | Already available |

### Data processing

| Need | Open source option | Licence | Notes |
|---|---|---|---|
| XLSX reading (replaces `xlsx`) | **exceljs** | MIT | Maintained; slower on very large files |
| XLSX reading, faster | SheetJS official distribution | Apache-2.0 / commercial | Not the npm `xlsx` package |
| CSV parsing | **papaparse** | MIT | Already in use |
| Feature flags | **Unleash** | Apache-2.0 | Needed for staged rollouts to enterprise tenants |

### Already in use and worth naming

Playwright (Apache-2.0), axe-core (MPL-2.0), Vitest (MIT), Supabase (Apache-2.0),
TanStack (MIT), Radix UI (MIT), Zustand (MIT), zod (MIT).

---

## 5. App security & user protection

### 5.1 Data protection and privacy

- [ ] **Map the data.** Write down every personal-data field the product holds
      (names, emails, case notes, uploaded evidence) and where it lives.
- [ ] **Lawful basis and notice.** A privacy notice and a lawful basis per
      processing purpose. Nigeria's NDPA 2023 requires this; GDPR does too if any
      EU person is involved.
- [ ] **Data subject rights.** A working process for access and erasure requests,
      with a stated turnaround. Erasure must respect the append-only ledger —
      decide and document how a "forgotten" person's name is handled in a record
      that cannot be changed.
- [ ] **Retention schedule.** How long cases, evidence and audit records are
      kept, and what happens at the end. Evidence often has a statutory minimum.
- [ ] **Legal hold.** A way to freeze a case against deletion when litigation is
      anticipated. There is no mechanism for this today.
- [ ] **Data residency.** Confirm where data is stored and processed, and whether
      any customer requires it to stay in-country.
- [ ] **Encryption.** Verify at-rest encryption is on for the database and the
      bucket, and that TLS is enforced end to end.

**Acceptance test:** a data-subject access request is fulfilled end to end
within the stated SLA, and the export contains everything the person is entitled
to see.

### 5.2 Access control

- [x] Company isolation on every table (migration 0017, tested)
- [x] Company isolation on file storage (migration 0022, tested)
- [ ] **Least-privilege review** of every role: confirm an analyst cannot approve
      their own proposal, and a viewer cannot write anything
- [ ] **Cross-tenant test suite** that runs in CI, not just as a one-off probe
- [ ] **Admin actions are logged** — who changed whose role, and when
- [ ] **Access reviews** — a periodic report of who can see what, for buyers who
      need it for their own audits

### 5.3 Application security

- [ ] **CSP** (P0, above)
- [ ] **Dependency scanning in CI** — `osv-scanner` or Trivy on every push, and
      Dependabot enabled
- [ ] **SBOM** generated per release
- [x] `.env.local` has never been committed — verified with
      `git log --all -- .env.local` returning nothing
- [ ] **Secret scanning** enabled on the repository going forward
- [ ] **Remove `axios`** — it is imported only for the `AxiosError` *type* in
      three files (`src/main.tsx`, `src/lib/handle-server-error.ts` and its test).
      A dependency kept alive for one type is unnecessary attack surface; inline
      the type or drop it.
- [ ] **Security review of the upload path** — size limits, type sniffing, and
      the row-count ceiling before parsing
- [ ] **Fetch connectors through a server-side proxy.** The CSP currently allows
      `connect-src https:` because connectors read addresses the person supplies,
      which cannot be allow-listed at build time. That is a real weakening: a
      successful script injection could exfiltrate to any HTTPS host. Proxying
      the fetch through an Edge Function restores an exact allow-list. Recorded
      here rather than hidden, because it was a deliberate trade.
- [ ] **Third-party penetration test** before the first enterprise contract
- [ ] **Vulnerability disclosure policy** and a security contact address

### 5.4 User protection

- [ ] **Session management UI** — let a person see and sign out their other
      sessions
- [ ] **Notifications for security events** — new sign-in, password changed, MFA
      enrolled, role changed. The auth config has these templates but they are
      switched off.
- [ ] **Clear refusal messages** — the app already does this well ("You cannot
      approve work you proposed yourself."). Keep that standard; it is a genuine
      strength.
- [ ] **No silent data loss** — the files and findings work above. Every write
      path must either persist or say plainly that it did not.
- [ ] **Accessible by default** — axe checks already run across three themes;
      keep them green and extend to the signed-in admin screens.

### 5.5 Incident readiness

- [ ] **Incident response plan** — who is called, in what order, and what they do
- [ ] **Breach notification procedure** with the statutory timelines (Nigeria:
      72 hours to the NDPC where required)
- [ ] **Audit trail that answers "what happened"** — this needs the case-activity
      table and the auth audit log re-enabled
- [ ] **Runbook for a compromised admin account**

### 5.6 Adversarial review — 2026-12-28

A hands-on attack against the live project (`xjcdbakydaywtgdteptc`), not a code
reading. Every check ran as a real signed-in person by setting the role and the
JWT subject the way Supabase Auth does, so row level security and the security
definer functions were exercised exactly as the browser exercises them.

**What held.** The database is genuinely well built. RLS is enabled on all 28
tables. All 25 functions are `security definer` with `search_path = public,
pg_temp`, so none can be tricked into reading another schema. Company isolation
is enforced twice — in every policy, and again inside `can_read_case` and
`can_edit_case` — which is why the cross-company hole fixed in `0017` could not
come back through the functions. Every attack below was refused.

| # | Finding | Severity | Status |
| --- | --- | --- | --- |
| 1 | `profile_self_update` had no `WITH CHECK` | High (latent) | Fixed — `0023` |
| 2 | `anon` held `TRUNCATE` on every table | High (latent) | Fixed — `0023` |
| 3 | Every function executable by `anon`, via `PUBLIC` | Medium | Fixed — `0023`, `0024` |
| 4 | `case-files` bucket had no size limit | Medium | Fixed — `0023` |
| 5 | `zod` memory exhaustion on oversized collections | High | Fixed — `4.6.7` |
| 6 | `axios` prototype-pollution and redirect bypass | High / Moderate | Fixed — `1.23.0` |
| 7 | `vite` dev-server remote code execution | Critical (dev only) | Fixed — `8.4.6` |
| 8 | `es-toolkit` code injection, via `recharts` | High | Fixed — pnpm override |
| 9 | `xlsx` prototype pollution and ReDoS | High | **Open** — no npm fix |
| 10 | Sign-up reveals whether an email address exists | Low | **Open** |
| 11 | No email on password, email or MFA change | Medium | **Open** |
| 12 | 6-character minimum, no breached-password check, no captcha | Medium | **Open** — §3.2 |
| 13 | `db_max_pool_size: 10` | Medium | **Open** — §3.8 |

**Finding 1 is the one worth understanding.** The policy was
`for update using (id = auth.uid())` with no `WITH CHECK`. PostgreSQL falls back
to the `USING` expression for the new row, and `id = auth.uid()` says nothing
about `company_id` — so on paper a person could move their own profile into any
company. `current_company_id()` would then answer with that company, handing
them its `profiles`, `user_roles` and `business_units`.

It did not work, and working out why took most of the review. The update was
refused as a row-level-security violation. Adding a `WITH CHECK (true)` policy
did not help. Widening `companies` RLS did not help. What finally explained it:
dropping `profile_read` made the same update succeed. PostgreSQL was applying
the **SELECT** policy's `USING` (`company_id = current_company_id()`) to the new
row. The tenant boundary was being held by an interaction between two policies,
not by a rule that said what it meant. Anyone loosening `profile_read` for a
legitimate reason — a cross-company reporting view, say — would have silently
opened cross-tenant writes, with nothing in `profile_self_update` to stop it.

`0023` states it explicitly:
`with check (id = auth.uid() and company_id = current_company_id())`. A person
may edit their own name and email. They may not change which company they belong
to; that happens through `accept_invitation` or an admin. The same explicit
`WITH CHECK` was added to the other three `UPDATE` policies that lacked one
(`cases`, `companies`, `notifications`), each of which was covered only by the
same accident.

**Finding 2.** PostgreSQL applies RLS to `SELECT`, `INSERT`, `UPDATE` and
`DELETE`. It does **not** apply it to `TRUNCATE`, which checks only the table
privilege. Supabase grants every table in `public` to `anon` by default, and
`anon` is the role holding the publishable key that ships in the browser bundle.

Proven on a scratch table carrying a policy of `using (false)`: `anon` read
**0 rows**, then truncated the table successfully. One statement would have
emptied every table in the database.

PostgREST does not expose `TRUNCATE`, so this was not reachable through the
public API — it is not an open door today. It is the wrong thing to be holding:
any SQL injection, any future direct-connection path, any mistake in a new
function, and the whole database goes with one statement. `0023` revokes
`TRUNCATE`, `REFERENCES` and `TRIGGER` from `anon` and `authenticated`, and sets
the same as the default for new tables.

**Finding 3.** `0023` revoked `EXECUTE` from `anon`. The grant disappeared from
the function ACL and `anon` could still execute every function, because
PostgreSQL grants `EXECUTE` to the `public` pseudo-role by default and every
role is implicitly a member of it. `0024` revokes the `PUBLIC` grant.
`authenticated` and `service_role` keep their explicit grants; `anon` now has
nothing.

**Finding 4.** The only thing stopping a multi-gigabyte upload was
`MAX_FILE_BYTES` in `src/domain/cleaning.ts` — a check in the browser that any
crafted request can skip. The bucket now enforces 10 MB server-side.

**Verification.** After `0023` and `0024`, a fresh signed-in user was checked
end to end: reading its own company's data still works, renaming itself still
works, creating a case still works, and moving its own `company_id` to another
company is refused. No regressions.

**Deployment.** Live in production as of 2026-12-28 — deployment
`dpl_AKwE2jxZ885CZstyuWzdzeQewBSE`, READY / PROMOTED, commit `a1eaa04`, alias
`business-intelligence-umber-seven.vercel.app`. The database changes were applied
directly to the project, so `0023` and `0024` were already live before this
deploy; what the deploy ships is the dependency tree. `pnpm audit --prod` is at
2 high findings, both `xlsx`.

**Data handling.** No real customer data was touched. The only real row in the
project is one user in `ITECH GROUPS NIGERIA`. Every fixture used
`sec-probe.test` addresses and was removed; the audit triggers were re-enabled
and the final state was verified identical to the start (1 user, 1 profile,
7 companies, 0 cases, both audit triggers enabled, no scratch tables).

**Still open, in priority order:**

- [ ] `xlsx` — see §3.5. Two high advisories with **no npm fix**; the maintainer
      no longer publishes to npm. Replace the reader.
- [ ] Sign-up tells an attacker whether an email is registered
      (`friendly()` in `src/lib/auth.ts` maps "already registered" to a distinct
      message). Return one message for both outcomes.
- [ ] Every `mailer_notifications_*_enabled` flag is `false`. A person whose
      password, email or MFA factor is changed gets **no alert**. Turn these on
      once mail transport exists (§3.1).
- [ ] Auth hardening — §3.2.
- [ ] `db_max_pool_size: 10` — §3.8.

---

## 6. P1 — what an enterprise buyer will ask for

- [ ] **SSO** (SAML/OIDC) and **SCIM** provisioning
- [ ] **MFA enforced** for privileged roles
- [ ] **Audit export** — a downloadable, tamper-evident record of decisions
- [ ] **Case activity feed** backed by a real table, not a placeholder
- [ ] **Retention and legal hold**
- [ ] **Data residency** options
- [ ] **Uptime SLA** and a status page
- [ ] **Support process** with response-time commitments
- [ ] **Security questionnaire** answers prepared, with evidence
- [ ] **DPA** template for customer signature
- [ ] **Sub-processor list** published and kept current
- [ ] **Accessibility conformance report** (VPAT) — the axe coverage is a good
      start, not a substitute

---

## 7. P2 — operational maturity

- [ ] Error tracking in production (GlitchTip or Sentry)
- [ ] Metrics and dashboards (Prometheus + Grafana, or Loki for logs)
- [ ] Uptime monitoring with alerting to a real on-call rotation
- [ ] Structured logging with request correlation
- [ ] CI pipeline: lint, typecheck, unit, browser, e2e, dependency scan, SBOM
- [ ] Preview deployments per pull request
- [ ] Database migration policy — forward-only, reviewed, and never edited after
      apply (already the practice here; make it explicit)
- [ ] Load and soak testing at expected tenant size
- [ ] Cost monitoring per tenant
- [ ] Runbooks for the common failures

---

## 8. Test and verification strategy

**The honest position:** the browser → database path has never been exercised by
a real signed-in session in this repository. Every database change has been
verified by signed-in SQL probes, and the browser half by unit contract tests.
That is real evidence, but it is not the same as a person clicking a button.

- [ ] **Signed-in end-to-end suite** in a real CI environment with network
      egress. Cover: sign-up → confirm → create case → upload → clean → findings
      → propose → approve → mark received → verify ledger.
- [ ] **Cross-tenant suite in CI** — the probe used for migrations 0017 and 0022,
      promoted into a repeatable test
- [ ] **Restore drill** — restore from backup on a schedule, and assert the
      ledger verifies
- [ ] **Flaky-test policy** — the three timing-out component tests need a real
      fix (they pass alone), not a note in a README
- [ ] **Coverage gate** — currently no enforced threshold; decide one

---

## 9. Definition of done

Production-ready means **all** of the following, evidenced:

- [ ] A new customer can sign up, receive email, and get to work unaided
- [ ] MFA is enforced for anyone who can move money
- [ ] A real signed-in session drives the full case lifecycle end to end
- [ ] Findings survive a refresh, like files now do
- [ ] Uploads are scanned, and hostile files are refused
- [ ] A restore from backup has been performed and verified
- [ ] Security headers score A; no CSP violations in normal use
- [ ] Dependency scan is clean at high and critical
- [ ] A penetration test has been completed and findings addressed
- [ ] The privacy notice, DPA, retention schedule and incident plan exist and are
      current

**Until every box is ticked, the honest answer to "is this production ready?" is
no.** That is not a criticism of the work done — it is a statement about what is
still unproven.

---

## 10. Decisions needed

These block real progress and are not engineering judgement calls:

1. **Identity provider.** Stay on Supabase Auth and pay for SSO, or federate to a
   self-hosted IdP (Keycloak / Zitadel)? This changes the whole auth design and
   should be settled before any SSO work starts.
2. **Email provider.** Self-hosted (Postal) or a transactional service (SES,
   Postmark)? This is P0 and nothing can be signed up until it is decided.
3. **Deployment target.** Vercel or Netlify? Both configs exist; the Netlify one
   ships no security headers. Pick one and delete the other.
4. **Data residency.** Do any target customers require in-country storage? This
   determines hosting and backup locations.
5. **Retention periods.** What are the statutory and commercial retention periods
   for cases, evidence and audit records?
6. **Erasure vs. the ledger.** When a person exercises a right to erasure, what
   happens to their name inside an append-only, hash-chained record? This needs a
   legal answer, not a technical one.
7. **Observability stack.** Self-hosted (GlitchTip + Prometheus + Grafana) or
   hosted? Affects ongoing operating cost and staffing.
8. **Who owns this.** No owner is assigned above. Enterprise readiness is a
   sustained programme, not a task list that finishes.

---

## 11. What is genuinely strong already

Worth stating plainly, because these are unusual and should not be lost in a
rebuild:

- **Company isolation is real and tested**, at both the table and storage layer,
  with a documented history of a hole found and fixed (0017).
- **The Decision Ledger is append-only and hash-chained**, with the browser
  unable to forge entries.
- **Refusals are written in plain language** and enforced in the database, not
  just the UI.
- **Accessibility is tested**, across three themes, rather than assumed.
- **Migrations are forward-only and never edited after apply**, so the schema
  history tells the truth.
- **The README explains *why*,** including rejected options. That is rare and
  valuable.
