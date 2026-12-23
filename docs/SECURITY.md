# Security

No certification or legal compliance is claimed. Have the privacy policy and terms reviewed before a public launch.

## Threats and controls

| Threat | Control | Tested |
| --- | --- | --- |
| Someone burns the AI quota | Fixed tasks, server-built prompts, size limits, limits a person and a day, kill switch | Unit |
| Instructions hidden in imported text | Data is fenced and labelled as untrusted, closing tags are removed, suspicious text is flagged. Model output cannot change anything without a click | Unit, browser |
| Script in imported or AI text | React escaping, DOMPurify for rich text, strict CSP | Browser |
| Formulas in exported spreadsheets | Cells starting with `=`, `+`, `-` or `@` are escaped | Unit |
| Requests from other sites | Origin check, required header, `SameSite=Lax` cookies | Unit |
| SQL injection | Bound parameters everywhere | By design |
| Reading another person's data | Owner id in every query | Unit |
| Guessed or leaked links | 192-bit keys stored as hashes, expiry, revocation, no-index | Unit |
| Stolen session | `__Host-` cookie, HttpOnly, Secure, hash in the database, 30 days | Unit |
| Faked sign-in | State and PKCE. Microsoft addresses never grant admin, because Microsoft does not verify them | Unit |
| Admin token guessing | 24 characters or more, constant-time comparison, rate limit | Unit |
| Secrets in the browser | Only `VITE_*` values reach the bundle. Connector tokens stay in memory | By design |

## Known limits

- **IndexedDB is not encrypted.** Anyone who can use the browser profile can read it.
- **Prompt injection cannot be fully prevented.** That is why AI cannot change numbers or act by itself.
- **Per-minute limits on cheap endpoints** are kept in Worker memory, so they apply to each server instance. AI limits are in the database and are exact.
- **A determined attacker** could use up the day's free requests. The result is an outage of `/api`, not a bill.
- `style-src` allows inline styles, because the chart and interface libraries set them.

## Dependencies

`npm audit` reports 3 high findings in packages used at runtime:

| Package | Comes from | Why it is not reachable here |
| --- | --- | --- |
| `image-size` | `pptxgenjs` | Used only in Node to read image files. The app puts no images in slides |
| `unzipper`, and `exceljs` through it | `exceljs` | The flaw is writing files to disk in Node. The browser build does not include it |

There is no compatible fixed version yet. Check again before each release.

## Checklist before launch

- [ ] `ADMIN_TOKEN` is random and stored in a password manager
- [ ] The Cloudflare account has two-factor sign-in and the Free plan
- [ ] No secret is in `wrangler.jsonc`, `.env.local` or Git history
- [ ] The live response headers match `public/_headers`
- [ ] A contact address is set, so problems can be reported
- [ ] Privacy policy and terms have been reviewed
