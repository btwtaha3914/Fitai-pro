# Administration and access controls

The local control panel is at [Administration](http://127.0.0.1:3100/dashboard/admin). Signed-out visitors are redirected to login. Ordinary accounts return to their own dashboard. The server checks the stored role on every admin request. Registration only creates members. The frontend never contains a bootstrap password.

## First administrator

After running the backend migrations through 008_management, open PowerShell in the project directory and run the following command. Use an unused email address. Enter a unique password at the local hidden prompts.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe create_admin.py
```

Log in at the site with that administrator. To grant another member access, select Users, find their email and choose Promote. Confirm with your own administrator password. Role changes, suspension, restoration and revocation end the affected member's sessions. An administrator cannot change their own access from the panel. Sign in again to start a new session.

## Operations

- Overview includes account counts, unexpired sessions, catalog size, unresolved reports and the last 50 administrative changes. The audit trail contains action labels, actor IDs and timestamps. It excludes passwords, tokens and private member data.
- Users supports search, paging and access management. Suspension is reversible. Private training records, measurements, nutrition diaries, plans and conversations are excluded.
- Exercises opens the existing editor. Archiving an exercise hides templates using that exercise until the template is updated or the movement is restored.
- Workouts publishes reusable templates in Workout Plans. Loading a template copies it into the member's editor. Changes to a template do not rewrite an already copied workout.
- Nutrition manages recipe titles, ingredients, servings by weight, steps, time and publication. Nutrient values and allergen tags come from the curated USDA food library. Published edits affect existing calendar references. Archived recipes stay readable in existing plans and are unavailable for new suggestions. The reference food dataset is read-only.
- Moderation handles reports for posts and replies. Hide, restore and dismiss actions are audited.
- Analytics displays 7, 30 or 90 UTC calendar days. Joined counts signups. Workouts count completions. Posts include replies. The dashboard shows aggregate data, including any test accounts present in the local database.
- Settings controls registration, publishing posts and comments, and a member overview announcement. Turning off posting keeps reporting available. Stale edits return HTTP 409.

## Verification and deployment limits

Run `.venv/Scripts/python.exe -m pytest tests -q` and `.venv/Scripts/python.exe -m tests.admin_browser` from backend with the local stack running. Management tests roll back database changes. The browser fixture creates temporary accounts and removes them afterward. The local API exposes its OpenAPI contract at http://127.0.0.1:8110/docs.

This is a local development configuration. Before production use HTTPS, secure cookies, a trusted proxy configuration, a shared rate limiter, least-privilege database roles, managed secrets, backup and restoration testing, audit retention and independent security review. Request counters are in memory. Header and access-control review references include the [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
