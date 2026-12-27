# Local membership operations

Apply Alembic through head. See [test billing](billing.md) for checkout, renewals and signed provider events.

## Defaults

Plan | Monthly USD | Annual USD | Messages per UTC day | Workout generations per UTC day | Saved routines
---|---|---|---|---|---
Basic | 0 | 0 | 5 | 1 | 3
Premium | 9.99 | 89.99 | 100 | 20 | No plan cap
Business | 39.99 | 399.99 | 300 | 60 | No plan cap

All accounts including staff start on Basic. A member may start one 7-day Premium trial using Compare plans. A trial or grant returns to Basic on expiry. Business defaults to 10 client and 1 trainer seats. See [coaching](business.md) and [video management](video-manager.md) for access rules.

## Controls

Super Admin can edit Plans, preview and publish revisions or restore an older version as a new revision. Changes apply to everyone immediately on the server. The dashboard refreshes membership on focus and within a minute. Checkout uses published USD cents. Pending quotes are checked again at confirmation. No customer is charged. Pausing grants blocks new assignments and trials without ending existing access.

Super Admin and Platform Admin can assign another eligible member a plan in Users → Subscription. Enter the grant duration and your password. Zero days creates an indefinite grant. Choose Basic to end a grant. No self grants. Membership and staff permissions are independent. Role changes and administrative plan changes are logged.

Coach messages and workout generation counters use PostgreSQL account locks. Weekly generation requests count when initiated. A successful coach workout uses a message and a generation. Clearing conversation history does not reset limits. The routine editor supports up to 50 saved routines regardless of plan. Downgrades preserve existing routines. Voice playback and speech recognition run in the browser. Professional video files and business functionality are not included in this release.

The anatomy model is now served from backend/ecorche.meshopt.glb via the authenticated API. Keep the existing anatomy attribution and license files together with any distribution.

## Phase 16

Visitors can compare active published plans at /pricing. Prices, savings, trial duration, seats and daily limits follow the current plan revision. The sign-in and registration flow preserves the selected tier and interval. Choosing a plan never authorizes payment.

Dashboard alerts show unfinished checkout, failed payments, scheduled changes, cancellation, trial expiry and renewals within seven days. These are in-app reminders only. The dashboard refreshes on focus and within a minute. The public pricing endpoint excludes member and transaction data.

Run python -m tests.billing_browser from the backend virtual environment with local services running for the pricing and checkout flow.
