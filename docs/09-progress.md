# 09 — Progress (admin-web)

Phases match `field-api/docs/09-progress.md`. admin-web can start each phase against the Prism mock of `openapi.yaml` before field-api endpoints exist.

## Phase 0 — Shell & admin foundations
| Item | FR | Status |
|---|---|---|
| Repo, CI (lint, boundaries, typecheck, unit, Playwright, axe, Lighthouse), tokens.css, fonts | NFR-W-* | ◐ all local checks run; CI workflow and Lighthouse not yet added |
| Vercel hosting: rewrites, 404, security headers and hashed CSP per page (`scripts/vercel-output.mjs`) | NFR-W-002, ADR-W02/W09 | ◐ routes unit-tested (`scripts/lib/vercel-config.test.mjs`); test deploy at a `*.vercel.app` address: login works, customer pages 404 until the `check: true` fix is deployed; `E2E_BASE_URL` run pending |
| Auth: login, change password, refresh, idle timeout | FR-AUTH-001..004, FR-W-002 | ☑ (W-E2 journey not yet automated) |
| Shell: header, sidebar, branch switcher, feature registry, `<Can>` | FR-W-001, FR-W-003 | ☑ |
| Users & roles, Permissions matrix, Settings, Flags, Audit | FR-USER-*, FR-RBAC-*, FR-SET-*, FR-FLAG-*, FR-AUD-003, FR-W-009 | ☑ |
| Shared UI kit: DataTable, Drawer, ReasonDialog, StatusBadge, MoneyText, KpiCard, EmptyState | FR-W-004/005/008 | ☑ |
**Acceptance:** W-E1, W-E2, W-E8, W-E9, W-E14 green; axe clean; shell JS ≤ 250 KB gzip.

## Phase 1 — Field operations MVP
| Item | Status |
|---|---|
| Overview dashboard, Inbox, ⌘K search | ☑ |
| Customers list/detail/map, tags, data freshness, pin approvals | ☑ (map lives at `/map` and approvals at `/pin-approvals`, because `/customers/<x>/` is rewritten to the detail page) |
| Collections, Conflicts resolution, Cash & deposits | ☑ (refund proof photo upload done) |
| Promises, Visits (photo lightbox), Notes tab | ☑ |
| Visit place: map of the visit point and the customer pin with the distance, link to the route of the day (FR-VIS-007, contract 1.81.0) | ☑ |
| Co-work: sessions, joint visits, single/joint stats and credit (FR-CW-004/005) | ☑ |
| Staff list/detail, Attendance (day grid, month matrix, corrections) | ☑ (leave approvals, holidays and shifts done 2026-11-17 on contract 1.12.0; staff page is gated by `module.reports` + `report.view` because it reads `/reports/staff-performance`) |
| Assignments & areas (map draw, bulk), Handovers | ◐ handovers done (area scope; individual-customer scope and staff-initiated requests later); areas and area assignments done at `/areas`; bulk customer assign from the list (2026-11-16); assign or un-assign one customer from its detail (2026-11-17, contract 1.11.0); drawing an area on the map later |
| Devices, System health (ERP, outbox, sync health) | ☐ |
| Mobile responsive pass (card lists, 360 px critical tasks) | ☐ |
**Acceptance:** W-E3…W-E7, W-E13 green; manager completes a full pilot day from a phone; every KPI links to its list.

## Phase 2 — Location
Live map (polling, freshness), Route history (polyline, stops, scrubber, events). **Acceptance:** W-E10, W-E11; route day renders < 2 s.

Status (2026-11-16): ◐ Live map at `/live` (30 s polling, freshness filter, mock GPS, low battery, break, tracking engine, link to today's route) and Route history at `/routes` (staff + day, track, numbered stops, gaps, day summary, events) are built against mocks and the live field-api endpoints. Left: time scrubber, field check against real phone data, `Stop.visitId` link when field-api fills it.

## Phase 3 — Reports
Staff performance, branch trends, aging, promise fulfilment, attendance reports, exports center, reconciliation, data quality, saved views. **Acceptance:** W-E12; numbers match API; Bangla PDF correct.

Status (2026-11-16): ◐ `/reports` has Branch trends, ERP reconciliation and Downloads (CSV/XLSX); staff performance lives at `/staff`. Bangla PDF done 2026-11-17 by printing report pages from the browser (owner approved). Left: aging and promise-fulfilment detail reports, attendance report, saved views, export history list (the API has no list endpoint; the page lists files built in the current session). Daily targets (`/targets`), data quality (`/data-quality`) and leaderboard (`/leaderboard`) done 2026-11-17 on contract 1.10.0, with target progress on Staff and Overview, report settings, server PDF exports and the data quality download.

## Phase 4 — Premium (as approved)
Broadcasts, leave approvals, day-sheet planner, print views, SMS logs.

Status (2026-11-17): ◐ brought forward on owner request: leave approvals (`/attendance/leave`), holidays and shifts (`/attendance/calendar`, shift in the user form) and notices with read tracking (`/notices`) are done on contract 1.12.0 with journeys and axe. Left: day-sheet planner, SMS logs.

## Status notes (2026-12-12: list pages refresh by themselves)
- ☑ Attendance, Collections, Visits (60 s) and Customers (120 s, 100-row page) reload on a timer that stops in a hidden tab and waits while a drawer, dialog or form is open; "Updated … · refreshes by itself" line with a Refresh now button (FR-W-088, ADR-W43). Unit, e2e (fake clock) and 390 px check green. No contract change.
- ☐ Conflicts list and its nav badge still reload on focus only (ADR-W43, follow-up).

## Status notes (2026-12-03, contract 1.65.0: secondary address)
- ☑ Contract **1.65.0** pinned (field-api `main` e13662e, PR #66; FR-CUS-025, ADR-081). Permission catalog 77 keys (`customer.address.request`, `.approve`, `.manage`).
- ☑ ERP and second address labelled on the customer header, Contact card (page and drawer) and list rows / cards, with who · branch, when and Pending approval; Add / Edit / Remove / Request change / History by permission; approvals page `/address-requests` with nav badge; inbox `customer.address_request` with context text (FR-W-085, ADR-W41). Unit, component and e2e (390 / 1440 px, axe) green.

## Status notes (2026-12-12: record dialogs)
- ☑ Collect dialog: one Idempotency-Key per payment (was one per dialog lifetime); Collect / New visit dialogs show server errors; Cancel labels; the New visit note is saved and shown (contract 1.84.0). Unit and e2e green.

## Status notes (2026-12-02, contract 1.60.0: admin overrides an attendance day)
- ☑ Contract **1.60.0** pinned (field-api branch `feat/attendance-override-1.60.0` 92845b4, PR #60; FR-ATT-017, ADR-079). Permission catalog 74 keys (`attendance.override`).
- ☑ Inbox context: broken promise shows customer, promised by (name · branch), promised amount and date, break count; contract 1.63.0 (FR-W-083).
- ☑ Override from the day list, the day drawer and the month matrix cell menu; Admin override badge, reason, by, when, ERP state and history; `countedPresent` / `manualHalfDays`; FUTURE_DATE, own attendance and LOCKED in words; refused overrides on ERP HR data (FR-W-082, ADR-W39). Unit, component and e2e (390 / 1440 px, axe) green.
- ☐ Re-pin to field-api `main` once PR #60 is merged (contract unchanged expected).

## Status notes (2026-12-02, contract 1.59.1: ERP HR attendance, payroll and targets)
- ☑ Contract **1.59.1** pinned (field-api `main` bab3ffd; FR-HR-001..006 from 1.59.0, ADR-077; 1.59.1 adds only the FCM push sender). Permission catalog 73 keys (`payroll.view`).
- ☑ Staff drawer tabs ERP attendance, Salary, Advance, Target (set with review), Shift & weekly off (edit); ERP targets (one team request `GET /hr/performance` since 2026-12-13, FR-HR-012) and Payroll pages under Staff; ERP HR data under Admin; hidden with a super-admin note when `erp.hrSync` is off; Settings `erp.hrSync`, `erp.hrCacheMin` (FR-W-081, ADR-W38). Unit, component and e2e (390 / 1440 px, axe) green.
- ☐ Ask field-api for team-wide HR lists if a branch grows past ~100 field staff (ADR-W38).

## Status notes (2026-11-30, contract 1.58.0: tracking that does not stop silently)
- ☑ Contract **1.58.0** pinned (field-api `feat/tracking-watchdog-1.58.0` 898c66e, PR #57; FR-LOC-014..018, ADR-076).
- ☑ Tracking status page `/tracking` under Staff with sidebar badge (open incidents), state filter and branch picker, 30 s refresh while visible; tracking day panel (`GET /tracking/gaps`) on the board, the live map and the attendance day drawer; inbox `tracking.lost` / `tracking.gps_off` open the person; attendance GPS off / Silent columns; no-location badge and note on promises and prospects; Settings → Tracking alerts (FR-W-080, ADR-W37). Unit, component and e2e (390 / 1440 px, axe) green.

## Status notes (2026-11-30, contract 1.57.0: why a record has no location or photo)
- ☑ Contract **1.57.0** pinned (field-api `feat/attendance-diagnostics-1.57.0` 27e6f0a; FR-ATT-016, ADR-075).
- ☑ Day drawer per record: source badge, location reason, photo state in the photo slot (stuck in red), "reached server … (offline …)", app version with old-app warning; phone status panel (device health) in the day, staff and user drawers; inbox `attendance.selfie_upload_stuck` opens the day; Settings `attendance.selfiePendingAlertHours` with help (FR-W-079, ADR-W36). Unit, component and e2e (390 / 1440 px, axe) green.
## Status notes (2026-12-03, contract 1.64.0: who promised and who paid)
- ☑ Contract **1.64.0** pinned (field-api `claude/promise-history-who`, PR #65 — not merged yet; FR-PRM-009, ADR-080).
- ☑ "Promised by" from the latest promise's maker on rows, the month box and work marks; Promise history tab from `GET /customers/{id}/promise-history` with maker · branch, owner, who paid, outcome drawer and promises by month (FR-W-084, ADR-W40). Unit, component and e2e (390 / 1440 px, axe) green.

## Status notes (2026-11-30, contract 1.54.0: promise history and broken-promise list)
- ☑ Contract 1.54.0 is in the pinned file (now 1.56.0 from #48); no re-pin.
- ☑ Promises: Broken (default) · Today · Upcoming · All tabs with counts; sidebar count (broken + partly kept); broken list with days since, ×N, who promised, paid / promised and Follow up; customers and map "Promise broken" chip with count; dashboard "Broken promises now" → Broken tab; customer page Promise history tab (now, this month, paged list with staff and date filters, chain drawer); row markers on customers, map, pins and ⌘K; paid-earlier + new open promise muted (FR-W-078, ADR-W35). Mock follows the server's cycle rules (guarded by `promise-cycle-fixtures.test.ts`). Unit, component and e2e (390 / 1440 px, axe) green.

## Status notes (2026-11-30, contract 1.56.0: ERP freshness and force sync)
- ☑ Contract **1.56.0** pinned (field-api main dbd8e32, PR #55; FR-ERP-010..012, ADR-074).
- ☑ Header ERP freshness chip (lag colour, webhook on/off, 30 s poll while visible) with panel: last push, pending, errors, sync all / this branch; branch switcher "এই branch sync"; customer page and drawer "ERP থেকে আবার আনো"; `erp.synced` UI event refetches customers, dashboard and collections; 2-minute page loop replaced by a queued fallback; system health shows the webhook (FR-W-077, ADR-W34). Unit, component and e2e (390 / 1440 px, axe) green.

## Status notes (2026-11-30, contract 1.55.0: small and big late)
- ☑ Contract **1.55.0** pinned (field-api `feat/attendance-late-tiers` c6e5fde; FR-ATT-015, ADR-073).
- ☑ Day list: late minutes + Small / Big late badge, Half duty badge, late / big late / half duty filter in the link; month: small lates (n/3), big lates, half days, late deduction in 0.5 steps; dashboard half duty count → list; staff performance half days; Settings: three new late rules with help, deprecated `lateDaysPerAbsent` hidden (FR-W-076, ADR-W33). Unit, component and e2e (390 / 1440 px, axe) green.

## Status notes (2026-12-05, shell on Microfinance pages)
- ☑ The other business's sections start folded, the open page scrolls into view, Ashar Alo branding on `/mf`, no ERP chip there, MF search hint, neutral 99+ counts. Unit and e2e updated.

## Status notes (2026-12-05, sidebar redesign)
- ☑ Sidebar redesigned: one neutral surface, one accent for the open page, group labels Operations / Manage, Microfinance last behind a divider and its label; `--nav-*` tokens replaced by `--sidebar-*` (design guide §2.4b), contrast test (AA). Screenshots checked at 1440 px light/dark and 390 px drawer.

## Status notes (2026-12-05, sidebar order and colours)
- ☑ Sidebar: Microfinance closes the menu below Administration; one teal accent shared by all Howlader sections and a deeper navy Microfinance panel as admin-only tokens (design guide §2.4b); sections renamed Field & visits, Team, Administration (FR-MF-001). Unit (order, contrast) and e2e updated.

## Status notes (2026-11-27, sidebar submenus)
- ☑ Sidebar sections fold open into submenus of their pages again (as dec58c6); the tab strip above pages is gone; fold state kept in the browser, the open page's section always unfolded; icon-only sidebar and phone menu covered (FR-W-075, ADR-W32). No contract change.

## Status notes (2026-11-26, contract 1.53.0: returned invoices shown, never counted)
- ☑ Contract **1.53.0** pinned (FR-CUS-024, ADR-071).
- ☑ "Returned ×N" / "Returned product customer" marker on the Customers table and cards, map list and pins, ⌘K results (FR-W-074, ADR-W31). Only-returned rows, cards, pins and ⌘K hits do **not** open (owner decision 2026-11-26, reverses PR #44): listed with the marker, `aria-disabled` + "Returned product customer: no open invoices"; a direct link still works.
- ☑ Customer page "Returned invoices" section with payments, returned viewer mode; "returned invoice" tag in the payment list, viewer and timeline. Nothing returned is summed client-side.
- ☑ Mock: mixed and only-returned customers, returned invoice numbers searchable. Unit, component and e2e (390/1440 px, axe) green.

## Status notes (2026-11-26, bad-tag borders)
- ☑ Bad-tag frames and chips on the customers table and cards, drawer and detail headers, map list, ⌘K search and customer picker; tag dialog with swatches and preview (FR-W-072, ADR-W30). Unit, component and e2e (390/1440 px, axe) green.
- ☑ Tokens v1.2: `shadow.sm` / `shadow.md` (light only), same values as staff-app.
- ☑ Tokens v1.3 `status.tag.<reasonCode | legal>` and `action.*`: final values from staff-app PR #61, identical in `tokens.css`, 03 §2 and `design-tokens.json`.
- ☑ Contract **1.52.0** pinned: ⌘K search results framed (`SearchResult.tag`), map list per kind (`MapPin.tag`, `tagged` fallback).
- Runaway-visit rule not mirrored (no visit outcome on admin list items).
- ☑ The two older a11y findings the new axe checks saw are fixed (FR-W-073): the < 640 px DataTable card is a plain container with one open button (no nested-interactive); the customer contact list keeps each `dt`/`dd` pair alone in its `div` (definition-list). The axe exclusions in `tag-borders.spec.ts` are gone; `a11y.spec.ts` covers the customers list and drawer at 390 px.

## Status notes (2026-11-24, batch 1124)
- ☑ A — Drawer padding fixed at the root (shared `Drawer` body pads `space.20`), guarded by a component test and an e2e over 11 drawers at 390/1440 px (FR-W-067).
- ☑ B — Audit log uses the shared date filter; server `from`/`to` (already in the pinned contract), no client-side filtering (FR-W-068).
- ☑ C — Sidebar 8 items with section tab strips; every page kept its URL (FR-W-069, ADR-W28). *Tab strips replaced by sidebar submenus on 2026-11-27 (FR-W-075, ADR-W32).*
- ☑ D — Requests inbox on contract 1.48.0 (FR-W-070, ADR-W29). Live: turn `module.requests` on in Feature flags.
- ☑ E — Area manager role in users, branch switcher and permissions (FR-W-071).
- Contract pinned on the branch: **1.48.0** (field-api main 360ce85). Before it, `main` read 1.46.0; no 1.47.0 contract was in this repo.

## Status notes (2026-11-23, batch 1123, contracts 1.45.0 and 1.46.0)
- ☑ Customers pager 100/500/1000 with numbered pages (FR-W-060; one request per page with contract 1.46.0 `offset`), map full screen (FR-W-061), pin approvals paged (FR-W-062), shared date filter on eight pages (FR-W-063), management dashboard (FR-W-064), promise follow-ups (FR-W-065), possible customers (FR-W-066). Settings: nothing new in 1.45.0.
- Header fits 390 px (was 407 px wide).
- Live: the dashboard needs `module.reports` ON (there is no `module.dashboard` on the server) and possible customers `module.prospects` ON in Feature flags.

## Status notes (2026-11-15)
- Verified: lint (incl. boundaries), typecheck, 69 unit tests, 21 Playwright journeys incl. axe on 19 pages, `check:permissions`, `check:i18n`, static export served with rewrites + hashed CSP.
- Bundle: first-load JS is 203–258 KB (Next's report); the 250 KB budget is exceeded on `/admin/users` and `/admin/audit`. Next step: lazy-load page components from the registry.
- Contract 1.3.0 adopted (2026-11-15): typed list envelopes, branch/user override GET, per-branch effective flags, `Deposit.userName`.
- Contract 1.2.0 adopted (2026-11-15): `location.trackingProvider`/`providerConfig`, `installmentPoisha`, `overduePoisha`, `areaName`, `no_location` flag, contact attempts.
- Handovers page uses `handover.create` as its route permission: the catalog has no view-only handover key, so viewers do not see the page.
- Contract 1.4.0/1.5.0 adopted (2026-11-15): typed visit/promise lists with customer and staff refs, from/to/outcome filters.
- Devices (`/admin/devices`) and System health (`/admin/system`) done 2026-11-16.
- Contract note: `Device` has `userId` only (names are joined from `/users`); `DeviceSyncState.userName` is present.
- Attendance photos (drawer per staff/day, no-photo badge) and the two selfie settings done 2026-11-16 on contract 1.8.0. Settings are edited globally only; per-branch overrides of settings have no UI yet.
- Co-work admin side done 2026-11-16 on contract 1.9.1 (field-api `main`): `/cowork` sessions, single/joint visit filter and partners on visits, single/joint/credit on staff, two settings. The invite/accept flow itself is staff-app work.
- Bulk assign from the customers list and the CI workflow done 2026-11-16. Contract 1.7.1 adopted (plain-array location proposals, audit export).
- Refund proof photo upload done 2026-11-16 (`proofMediaId`, presigned upload).
- Map pins and single-customer assignment done 2026-11-17 on contract 1.11.0 (owner request): set or move a customer's pin on a map with a fixed centre pin or pasted coordinates (applies at once), assign one customer to a staff member of its branch or end a direct assignment, fix links from data quality, method and phone distance on pin approvals.
- Real ERP shape done 2026-11-18 on contract 1.13.0 (owner request; field-api ADR-033): invoice details, credit sales, rolled lines hidden, returned invoices not collectable, ERP risk badge, ERP receipts and collectors on payments, ERP employee picker in the user form, conflict hints, branch map points in Settings (FR-W-025..027, ADR-W17).
- Branch pins and "my location" on the live and customer maps done 2026-11-18 (FR-W-034); location was blocked by our own `Permissions-Policy` header, now `geolocation=(self)`; `img-src` allows the API origin for photos served by field-api 1.18.0.
- 2026-11-18 (contract 1.17.0, owner request): reload keeps the login on Vercel through the same-origin API proxy (ADR-W19), total customers shown (FR-W-030), "Sync from ERP" button (FR-W-031), delete a pin with a type-to-confirm dialog (FR-W-032, ADR-W20).
- Map pins and invoice viewer done 2026-11-18 on contract 1.14.0 (owner request; field-api ADR-035): map opens on Patuakhali district and keeps the user's view, map-pin shaped pins coloured by payment state with a colour legend that filters, installment/credit invoice filters on the map and customer list, invoice viewer tab with every installment, paid-on dates and receipts, credit pay-by date, ERP money lines (FR-W-028/029, ADR-W18).
- Staff in several branches done 2026-11-18 on contract 1.19.0 (owner request; field-api ADR-038): user form takes several branches for field staff with a home-branch picker, settings section Customers (staff see whole branch / assigned only, staff pin approval), visit flag relabelled (FR-W-033).
- Admin tasks for staff done 2026-11-18 on contract 1.20.0 (owner request; field-api ADR-037): `/tasks` with give / verify / send back / cancel, nav badge, journeys and axe (FR-W-035, ADR-W21).
- Map places done 2026-11-22 on contract 1.38.0 (owner request; field-api ADR-051): `/places` list + map, add / edit / move / remove, `/places/move-requests` queue with approve / reject, places layer with labels on the customer map, journeys at 1440 and 390 px and axe (FR-W-056, ADR-W24). Needs `module.places` turned on in Admin → Flags.
- Places on every map done 2026-11-22 (owner decisions; contract 1.42.0): square icon markers with street-map zoom levels (none < 13, icon 13–15, icon + name ≥ 16) on the customer, live, route, pin-approval and every picker map; no branch on new places, list shows every place; maps open on Galachipa at zoom 12 (FR-W-056, ADR-W25).
- Page audit and map layer done 2026-12-13 (ADR-W46): all 45 Howlader pages screenshotted at 390 / 1440 px and reviewed (ranked list sent to the coordinator; redesigns follow page by page); one tile layer with an OpenStreetMap fallback and notice, fit after resize, accuracy circles, places page shows places at any zoom, customer map opens on all branches with a no-pin count. Settings → Maps done the same day on contract 1.96.0 (FR-W-091, ADR-W47); visits and collections use `pinCheck`, tracking shows approximate location. Contract 1.99.0 the same day (FR-W-092, ADR-W48): payroll and ERP targets each one request, Collections total by ERP stage, address suggestion at a pin. Audit A6–A7 the same day: overview figures follow their module flags, the attention list moved up and ranked; /targets lists branches on "All branches". 2026-12-14: contract 1.101.0, per-staff day view in the staff drawer (FR-W-093). Contract 1.103.0: Collections figures open exactly their rows (`stage`); approximate location on Devices. Permissions page: filter by words / module on every tab, one role column on a phone. Settings: one section at a time from chips on every screen. Contract 1.100–1.102 in the panel: lists read to the last page, conflict next steps, overlapping leave.
- Place dialog 2026-11-23 (owner request): wide dialog with a tall map beside the form, and "paste coordinates" like the customer pin dialog (FR-W-056).
- Admin field operations done 2026-11-20: Create Promise on `/promises` (`promise.create`), Collect Cash on `/collections` (`collection.record`), Record Visit on `/visits` (`visit.record`), all with no device location required from admin panel, shared `CustomerPicker` component. Auto ERP sync for users with `erp.sync` (every 10 minutes at first; every minute since 2026-11-22, owner request).
- Route history time scrubber and the sidebar in four groups done 2026-11-20; CI on `main` repaired 2026-11-21 (type error in the scrubber model, unit test added).
- Extra phone numbers done 2026-11-21 on contract 1.23.0 (owner request; field-api ADR-042): ERP / added marks, add several at once, remove an added one (FR-W-036).
- Work marks on every customer row, "this month" on the customer, invoice counts done 2026-11-21 on contract 1.24.0 (FR-W-037/038).
- Settings page fixed to the server's real keys, per-branch scope, duty hours with break windows, overtime and late-day settings done 2026-11-21 (FR-W-040/041; the new attendance settings need contract 1.25.0).
- Overtime, over-break and late-days-as-absences on the attendance pages done 2026-11-21 on contract 1.25.0 (FR-W-042).
- Collection board (verified money, every branch, month and all time) and its scope setting done 2026-11-21 on contract 1.26.0 (FR-W-043).
- Cash on hand: the collections behind a collector's cash (drawer) done 2026-11-21 on contract 1.27.0 (FR-W-044).
- Print / PDF button on thirteen more pages done 2026-11-21 (FR-W-045).
- Staff activity page and bell done 2026-11-21 on contract 1.28.0 (FR-W-046).
- Customer list: paid this month / not paid this month filter done 2026-11-21 on contract 1.29.0 (FR-W-047).
- Visit outcome `runaway` (পলাতক / Runaway) in the visits list, filter, drawer, record-visit dialog, co-work visits and activity feed; unknown outcomes show their raw code; done 2026-11-22 on contract 1.41.0 from field-api PR #37 (master FR-VIS-006).
- Photo storage page (Cloudinary or server storage, previous months per month, typed `DELETE <YYYY-MM>` purge with progress, alert from the 5th on the page, dashboard and nav) and "Delete photos of this day" in the attendance drawer with the "Deleted by admin" log, done 2026-11-22 on contract 1.37.0 (FR-W-054, FR-W-055, ADR-W23).
- Deposits are read-only and show what they contained (collections with method, ERP state and receipt; cash / non-cash / count; posted vs on its way), verify / reject / delete removed, warning badge for users without an ERP employee link, done 2026-11-22 on contract 1.35.0 (FR-W-053, ADR-W22).
- Voided and edited collections in the drawer and list, three new activity lines (contract 1.33.0, FR-W-050) done 2026-11-22.
- Delete a deposit (reason, "Deleted" tab, audit labels for withdrawn/edited collections) done 2026-11-22 on contract 1.32.0 (FR-W-049).
- Deposit detail (collections one deposit covered) and the promise behind every cash line done 2026-11-21 on contract 1.30.0 (FR-W-048).
- Contract 1.44.0 done 2026-11-23 (owner decision: every ERP customer and invoice shows): cash sales with nothing due and unknown kinds treated like cash, who visited / paid / promised on the customer (Office for unknown, field money labelled not in ERP yet), Sync from ERP until done with skipped rows and failed branches, `erp.customerScope` in settings (FR-W-057, FR-W-058, ADR-W26).
- Next: mobile pass, lazy-load map bundles; Phase 2 scrubber and showing visit/collection events on the route map (`events.data`, `Stop.visitId`, field-api 1.7.1); remaining Phase 3 reports.

## Contract gaps reported to field-api
All answered in contract 1.3.0 (2026-11-15):
1. Response schemas added for `GET /collections/conflicts`, `/cash/deposits`, `/notifications` (review-queue since 1.1.0). Casts removed.
2. `GET /rbac/overrides/branch/{branchId}` and `/rbac/overrides/user/{userId}` added. The branch tab now reads the real list (workaround removed).
3. `GET /feature-flags/effective?branchId=` added. The shell uses it for a super admin viewing one branch.
4. `Deposit.userName` added and used (cash positions remain the fallback).
5. Person names stay plain strings in v1 (changing would break clients). Accepted.
6. "50 keys" was a miscount in the spec text; the catalog table (46 keys) is the source of truth. Closed.

**2026-12-04 (contract 1.66.0):** Ashar Alo W1 done in code: MF session (exchange / MF login), `mf.*` gating, Microfinance section and badge, nine administration pages (FR-W-086, ADR-W42). Not yet exercised against a live staging API; Playwright journey for it is still to be written.

**2026-12-04:** Ashar Alo W2 (customers and loans pages) done in code; map page and import still open.

**2026-12-05 (contract 1.70.0):** FR-W-036 extended: a pencil on added phone numbers edits them in place (`PATCH /customers/{id}/phones/{number}`); unit and component tests; e2e step still to add.

**2026-12-16:** Audit list B (3) done: photo storage money proofs in a danger zone with count and second acknowledgement; delete up to a chosen month.
**2026-12-16:** Audit list B (5) done: "Copy link" in the page header of every filtered page.
**2026-12-16:** Audit list B (6) done: day-first dates everywhere. One shared `DateInput` (type DD/MM/YYYY or pick from a calendar) replaces the browser date box in 16 Howlader forms and filters; MF untouched.

**2026-12-16:** Audit list B (1, part 3) done: System page in plain words, problems first, one ERP status, failed ERP posts as the top alert. Audit list B (1) complete.
**2026-12-16:** Audit list B (1, part 2) done: feature flags grouped, named in plain words, money impact when turning off.
**2026-12-16:** Audit list B (1, part 1) done: audit log shows record names and summaries (contract 1.61.0) and filters by who.

**2026-12-16:** Audit list B (2, part 1) done: Collections flag and collector pickers; Stuck items branch column, most urgent first, age tone.

**2026-12-16:** Audit list B (2, part 2) done: Attendance status chips and row menu; Staff KPI links, phone cards, route link. Cash and Money-day follow.

**2026-12-16:** Audit list B (2, part 3) done: Cash holdings first and filtered KPI links; Money of the day branch links, phone cards, alert on the problem amount. Audit list B (2) complete. (The audit note "Decision (old deposits) column on every row" no longer applies: the column is not on the page.)

**2026-12-16:** Permission catalog (Howlader) in line with field-api: second address and extra phones changed or removed directly only by the super admin, as the server enforces.
**2026-12-16 (contract 1.106.0):** Owner report fixed: inbox and activity show who made a promise, and who follows it up when different.
**2026-12-28:** Static server: a malformed URL gets 400 instead of stopping the server; `pnpm start` added (NFR-W-002 hosting).
**2026-12-28:** Owner report fixed: the attendance month prints whole, on landscape A4 (FR-W-045).
