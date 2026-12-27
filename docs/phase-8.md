# Progress and community

Run alembic upgrade head from backend in the project environment. Revision 007_progress adds private measurements, member discussions, likes and reports. The API checks session ownership on every private query. All movement history uses completed workout snapshots. Earlier entries may lack weight or timing metadata. No load is inferred for those entries.

Open /dashboard/progress. Weekly and monthly activity charts summarize recorded time, sessions and sets. Click a date in Consistency to filter training history. Exercise performance shows the last twelve sessions and an expandable list of all records. Logged loads are optional kilograms per set. Holds use logged seconds. These are self-reported observations, not clinical measures of fitness.

Generate summary compares two rolling seven-day windows using the browser's current UTC offset. The local MiniLM encoder ranks calculated statements against saved goals. An offline fallback uses fixed ordering. No personal measurements are sent to the model. Nine milestones use all completed sessions, time, sets and unique exercises. Sharing opens a draft and never publishes automatically.

At /dashboard/community members appear under stable member numbers. All members can see published text and attached badges. Text is rendered as plain text. Private measurements, session details, goals and contact information are not attached. Free text may still identify an author. Delete removes a post and its replies. Reporting sends a reason to admins and does not automatically hide the entry. Moderators can dismiss a report or hide and restore entries. Hidden discussions and replies are excluded from public member activity. Refresh loads changes from other accounts. This is a local development community without push delivery.

Run python -m pytest tests/test_progress.py from backend, then node tests/progress.mjs from frontend against the local build. The browser test uses a fictional member and deletes its temporary post.
