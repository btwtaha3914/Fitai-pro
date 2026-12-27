# FitAI staff access

Apply the local migration with `alembic upgrade head` in the backend environment. Existing admin accounts retain full owner access. Review all previous administrators before adding staff. The local create_admin.py command is for bootstrapping a new owner.

Open /dashboard/admin after sign-in. Roles shows account counts, permissions and a tool preview. Choose View accounts to filter Users. Search for a member, choose Change role and confirm with your own password. The affected member must sign in again. To remove staff permissions assign Member. You cannot change your own account here. Grant Super Admin only to another trusted owner. Every owner can change another owner's role.

## Access boundaries

- Super Admin controls staff assignments and all tools.
- Platform Admin manages ordinary members, moderation, analytics, audit and settings.
- Support Agent searches accounts and revokes ordinary member sessions.
- Content Manager edits exercises, workouts and nutrition. Fitness Expert edits exercises and workouts. Nutrition Expert edits nutrition.
- Moderator handles community reports. The alert count refreshes every 30 seconds while visible.
- AI Manager sees aggregate conversation count only. Finance Manager can review subscription metrics, export transactions, manage coupons and issue test refunds. See [billing](billing.md).
- Member has no platform access. Staff roles are independent of future subscription and business organization roles.

One role per account. Permissions are defined in backend/app/permissions.py. The access preview lists enabled tools and does not impersonate members. Audit displays the latest 50 changes. Use the role filter to reassign specialist accounts before any migration downgrade.

## Workspace routing

Staff sign in through /login and land at /dashboard/admin. Staff tools are limited by role. Member accounts land in their personal dashboard and cannot enter the staff workspace. The two shells are separate. To test the member experience, use a separate member account.

Under Users, search by email and choose Assign plan. Choose Basic, Premium or Business, set the duration in days (0 for indefinite), then confirm with your administrator password. Basic clears grants or trials. Active billing agreements must end first. Changes are audited and self-grants are blocked.
