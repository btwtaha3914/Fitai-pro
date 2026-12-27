# Phase 15 · Test billing

No deployment or live payment mode. Install backend requirements and run Alembic upgrade head from backend. Restart the API and rebuild the frontend. Use /dashboard/billing as a member and /dashboard/admin#Finance as Finance or Super Admin.

## Simulator

BILLING_MODE=sandbox requires a local PostgreSQL host and loopback HTTP app origin. Use a development database only. Anyone with a local member account can simulate success without paying. Do not expose the simulator via a proxy or tunnel. Use separate databases for simulator and Stripe tests. Do not carry test memberships into production.

Basic is free. Premium defaults to $9.99 monthly or $89.99 annual. Business defaults to $39.99 monthly or $399.99 annual. Published plan changes may override these USD prices. Checkout reviews the current quote and rechecks it on submission. Coupons reduce the first invoice. Simulated switches take effect at renewal. Cancellation preserves the paid period. Refunds do not cancel future payments.

Renewal processing runs while the API is running. Test payment settings can simulate a missed renewal. Check past-due access and retry from Billing. Search and download invoices and receipts. Finance can filter transactions, export CSV, inspect recurring revenue, manage coupons and issue partial or full test refunds with password confirmation. Another finance user must handle your own refunds.

## Stripe test setup

Use a separate local test database. Configure backend environment variables from .env.example. Use stripe_test mode, a test secret key and the webhook signing secret. Map Premium.monthly, Premium.annual, Business.monthly and Business.annual in STRIPE_PRICES to distinct test recurring USD prices matching the published plans. Configure the [Stripe customer portal](https://docs.stripe.com/api/customer_portal/sessions/create) in test mode with those products, payment method updates, cancellation and plan changes. Check proration and failed-payment retry settings in Stripe.

Forward [signed subscription events](https://docs.stripe.com/billing/subscriptions/webhooks) to http://127.0.0.1:8110/api/v1/billing/webhook using Stripe CLI test mode. Include checkout.session.*, customer.subscription.*, invoice.*, charge.refunded, refund.updated and refund.failed. Use API version 2024-06-20 for compatibility. Verify checkout, abandonment, portal changes, renewal failures, recovery and refunds against Stripe before considering production. Signed fixture tests use mocked provider responses and cannot confirm the provider configuration.

## Local QA

From backend run .venv/Scripts/python.exe -m pytest tests and, with local services running, .venv/Scripts/python.exe -m tests.billing_browser. Browser tests use temporary members and Microsoft Edge.

For a forgotten local Super Admin password, run .venv/Scripts/python.exe reset_admin.py in a private interactive terminal. Existing active admins only. This replaces the password, revokes all sessions and clears the old recovery code.
