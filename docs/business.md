# Business & coaching

The local dashboard is at /dashboard/business. Apply migrations through 012_business before starting the local API. Admin rights do not change a personal membership.

## Start a gym

A Business member with Client management enabled creates one workspace. Set a name and customize its monogram, color and welcome text in Branding. An owner has a separate seat. The default plan permits one additional trainer or scheduler and ten clients. Pending invitations reserve seats for seven days.

Owners invite people under People. Give the one-time code to the recipient privately. The recipient signs up or signs in with the invitation email and enters the code under Business & coaching. No email service runs. Revoke a lost code and issue a fresh one. Clients can join on any personal plan and can opt in or out of sharing workout totals for the period since joining, limited to the most recent 30 days.

## Roles and workflow

- Owners manage seats, brand settings, coaching, schedules, attendance, and the manual USD ledger. The ledger records funds received elsewhere. Voiding an entry does not refund money.
- Trainers work with the gym’s clients, private coaching videos, notes and appointments. Schedulers can view the roster and manage bookings and attendance. Scheduling staff cannot read coaching discussions or financial records.
- Clients see their own assigned work, assessments, coaching discussions and videos. Messages are shared with the gym’s owner and trainers. Staff notes and payment information stay out of client views. Private diary data and AI chats are never shared through the workspace.
- Use the existing workout planner and AI companion to prepare templates, then assign the current or saved workout to one or more clients. Meal assignments contain recipe snapshots. Assignments do not automatically overwrite a client's diary or calendar. Clients can open assigned workouts in their editor and mark plans complete.
- Select several clients when booking a class. Attendance is tracked per participant. Cancel and rebook to move a session. The app checks coach and participant time conflicts. Membership labels describe business status. Remove access separately to revoke a connection.
- Private MP4 and WebM uploads are limited to 80 MB and stored under backend/.media/clubs. Upload authorized recordings only. Clients can submit technique clips. Staff can compare two clips and leave time-stamped feedback. Archiving a library original also withdraws assigned copies. Archival does not delete stored bytes.
- Charts cover six calendar months. Reports are downloadable text summaries. The dashboard refreshes on focus or every 30 seconds when visible. An expired Business plan pauses workspace access.

Local checks include tests/test_business.py and python -m tests.business_browser. The browser test uses temporary accounts and removes the test gym on completion.
