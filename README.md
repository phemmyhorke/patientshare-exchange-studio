# PatientShare 2.1
### Patient-Controlled Exchange Studio

**A digital health product prototype by Femi Oke.** Select the records that matter, preview the exact authorized snapshot, and manage future access with a traceable consent lifecycle.

[**Launch the interactive portfolio demo**](https://phemmyhorke.github.io/patientshare-exchange-studio/) · [Original SMART on FHIR app (v0.1.3)](https://phemmyhorke.github.io/patientshare-smart-on-fhir/) · [Original submitted source](https://github.com/phemmyhorke/patientshare-smart-on-fhir)

*Version 2.1 interface, synthetic portfolio demonstration, December 31, 2026.*

![The home page offers a fictional chart or the separate SMART reader](verification/v2.1/00-home.png)

![The review step: one record the clinic will see above a tear line, and a confidential note that stays with the patient below it](verification/v2.1/04-review.png)

> **Research and portfolio prototype.** All records and recipients are fictional. GitHub Pages uses an independently hosted, free Node.js API for cross-device synthetic sharing. A browser-local simulation is available with ?demo=browser; those links work only across tabs of the same browser profile. The Node server can also be run locally. Neither version is a clinical service, verified regulatory compliance implementation, certified SMART Health Link, or production-ready security system.

## Product opportunity

Patient-facing interoperability is not just a data-retrieval problem. A usable sharing experience must help a patient understand the information being disclosed, omit records that do not have the required permission, preview the result, and see what happened afterward.

PatientShare 2.0 explores that experience with a deliberately bounded synthetic test. It builds on the original HL7 Break the Code cohort application, without replacing the submitted v0.1.3 release or its validation record.

| Product decision | User value | Observable behavior |
| --- | --- | --- |
| Searchable health history | Find relevant clinical information | 13 authored synthetic records across two fictional sources |
| Record-level disclosure | Choose exactly what to share | Select individual records; a restricted document stays withheld unless separately authorized |
| Recipient preview | Reduce surprises before release | Preview the permitted set, with optional identity fields |
| Encrypted snapshot | Reduce unintended plaintext exposure in the demo | Browser-side AES-GCM; link key and six-digit passcode |
| Access manager | Manage ongoing access | Time-limited snapshots and explicit withdrawal of future retrieval |
| Activity and evidence | Explain what happened | Policy decisions, publication, retrieval and lifecycle events; JSON export |

## Experience the consent lifecycle

1. On the home page choose **Explore a fictional chart** (or resume the current demo), then open **Share** and choose **Try an example**. The routine and restricted notes have the same FHIR resource type but different synthetic permissions.
2. The preview initially contains **routine-R only**. The restricted note appears below the tear line, under **Stays with you**. Choose **Create secure link** and open **See what they see** in another browser profile or device for hosted mode, or a second tab in browser-only mode. Enter the separate passcode.
3. Return to **Share** and turn on **Allow the private note**. Create a new link. The recipient now sees **routine-R and restricted-S**.
4. Withdraw that permission. The previous restricted snapshot becomes unavailable; a fresh snapshot contains **routine-R only**.
5. Open **Activity**, choose **Check for new activity**, then **Download log** to export the synthetic activity trace.

<img src="verification/v2.1/07-clinic-view.png" alt="What the clinic sees after unlocking: the patient, the time left, and the records grouped by type" width="820">

The goal is to make both the permission decision and the recipient-observed outcome visible. Retrieval events record encrypted bytes being accessed, not clinician identity or human reading.

## Interface and design decisions

Version 2.1 is built around one question: what leaves, and what stays with you? The review step shows the outgoing packet as a sheet with a tear line. Records the clinic will receive sit above it; anything withheld sits below it, next to its separate permission. Sharing is a three-step flow (choose, review, hand over) that ends on the QR code, passcode and time left. The interface uses plain language, with FHIR types and identifiers under **Technical details**. The Exchange Studio uses the original reader’s locally bundled IBM Plex Sans typography, six text sizes, a restrained clinical palette, a persistent desktop navigation rail, mobile bottom navigation, and a structured recipient preview. The original product dashboard has been restored with the selective-disclosure explanation, patient identity strip, live summary metrics, recent history and sharing controls. The shared typeface and restrained palette connect both applications while the Exchange Studio retains its own sharing mark and privacy panel. The entry screen explicitly distinguishes opening a fictional chart from connecting to the separate read-only SMART reader. The design system, including the correct four IBM Plex weight mappings, is checked by automated tests. Screenshots directly under `verification/` show the earlier December 28 prototype; those in `verification/v2.1/` show this version.

## Product architecture

| | GitHub Pages browser-only mode | Hosted or local Node API |
| --- | --- | --- |
| Experience | Responsive vanilla JavaScript, HTML and CSS | Same experience |
| Snapshot encryption | Web Crypto AES-GCM, PBKDF2-derived key | Same |
| Transport | Browser-local storage; simulated retrieval across same-profile tabs | Loopback Node HTTP, ephemeral opaque ciphertext |
| Lifecycle | Local expiry/withdrawal; applied within the same browser profile | Server enforces expiry and owner-capability revocation for active links |
| Evidence | Browser-local simulation trace | Client and observed server retrieval events |
| Scope | Fictional records only; no cross-device delivery | Fictional records only; not exposed as a production service |

The original publicly submitted SMART reader remains separately linked for the verified SMART-on-FHIR workflow. The copied reader under `public/records/` is preserved for the sample-data experience; its live SMART callback has not been verified at this alternate origin. No connected FHIR record enters the sharing demonstration.

## Run locally

Requires Node.js 18+; no runtime dependency install is needed for the prepared build.

```sh
git clone https://github.com/phemmyhorke/patientshare-exchange-studio.git
cd patientshare-exchange-studio
node server.mjs
```

Open `http://127.0.0.1:4175/` to exercise the actual local HTTP transport. The server is bound to loopback. Stop it with Ctrl+C. The data store is ephemeral; active sender capabilities are kept in the running page session.

For the static browser-only mode, use a local static server rooted in the repository and open its root index. A secure context (HTTPS or localhost) with browser storage enabled is required.

## Optional hosted sharing API

The repository includes a Render Free service blueprint, with an explicit synthetic-only hosted mode and the specific GitHub Pages origin allowlisted. The server does not serve the frontend in hosted mode. The browser does not send credentials/cookies and never falls back silently from server-backed mode. Before enabling the live endpoint in `public/runtime-config.js`, verify HTTPS, health, CORS preflight, recipient retrieval and revocation across two browser profiles. The configured public endpoint is the free Render Node service, verified December 31, 2026. The free service can sleep or restart; links are ephemeral. Use [browser-only mode](https://phemmyhorke.github.io/patientshare-exchange-studio/public/?demo=browser) if the backend is unavailable.

## Validation

```sh
node --test
```

The original local prototype recorded author-side recipient observations for routine-only, both records, and routine-only after withdrawal. It also checked wrong passcodes, QR rendering, mobile layout and trace reconciliation. See [December 28 verification notes](verification/RESULTS.md).

The GitHub Pages adaptation adds six automated browser-storage contract tests for opaque payload storage, blocked owner operations, revocation, expiry, invalid input, storage unavailability, and isolation between browser profiles. On December 31, 2026, the four original tests, six browser-transport tests and two hosted-API tests passed (12/12) under Node.js v22.16.0. These are prototype checks, not external clinical validation.

Version 2.1 adds six interface tests, for 18 in total. The local browser suite passed 35 screen checks with no page errors; the exact recipient sets were routine-only, both records, then routine-only after withdrawal. `python tests/browser_demo.py` also runs the whole sharing flow in a browser against the local server: exact recipient record sets, a wrong passcode, permission withdrawal, a changed recipient, a link reaching its time limit, a server failure, keyboard focus, text contrast, and phone, small-phone and tablet widths. It needs Python and Playwright.

*Original local prototype recipient observation, December 28, 2026.*

![Recipient view with a single permitted synthetic record](verification/05-recipient-routine.png)

## Security and ethical boundaries

- Synthetic data only. Do not enter or upload real patient information or other sensitive data.
- A passcode is not clinical identity authentication. Anyone with the necessary key, passcode and access to the demonstration's transport can decrypt the snapshot.
- Withdrawal stops future retrieval within the demonstration's transport. It cannot recall earlier downloads, screenshots or copies.
- Browser-local storage is not a trusted enforcement boundary and can be modified by the browser owner. It is distinct from the Node service. Browser storage may persist until expiry/pruning or user clearing; do not store real records.
- Scope does not include state-specific consent policy, proxy/minor authorization, legal consent determinations, or production compliance. The restricted-note scenario illustrates permission and release behavior, not a certification.
- No patient identity verification, independent organizational adoption, or production integration is claimed.

## Repository guide

- `public/`: interface, synthetic fixtures, encryption, QR rendering and transport adapter.
- `server.mjs`: loopback-only HTTP reference service.
- `tests/`: server, crypto, policy, browser transport and interface tests, plus the end-to-end browser script.
- `verification/`: dated synthetic demonstration screenshots and original verification notes.
- `LICENSE`, `NOTICE`, `THIRD-PARTY-NOTICES.md`: Apache-2.0 and component notices.

## About the author

**Femi Oke** | Product Management · Digital Health Interoperability · Secure Data Exchange

[LinkedIn](https://www.linkedin.com/in/femi-oke/) · [GitHub](https://github.com/phemmyhorke)

PatientShare began as a cohort project for the HL7 Break the Code initiative. The original release and this separate development prototype illustrate product requirements, acceptance criteria, iterative validation and privacy-conscious user experience. The project uses open-source components and AI-assisted development; see the notices and source for the implemented scope.

**License:** Apache-2.0.
