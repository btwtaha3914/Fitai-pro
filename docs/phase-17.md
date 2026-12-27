# Phase 17 local review

Deployment paused. No GitHub publication or Vercel deployment.

## Form coaching

Open AI Fitness Coach → Form coach. Enter a focus such as “train chest today” or select a category. Choose goal and experience. Review each of four movements, then use the planner button to replace the editor workout after confirmation. Templates use the active library and its existing local clips. Cues are written for each exercise. Side-by-side schematic diagrams cover selected mistakes. Voice uses the existing membership permission and browser speech synthesis. This is a guided practice tool, not automated live correction of every exercise.

The photo and camera option estimates one visible knee angle from the side using MediaPipe Pose Landmarker Lite, using the browser CPU. The 145° divider selects a bent or straighter example for practice. It is not an assessment of safe depth. No uploaded image, body classification or automatic load prescription. The user chooses whether to apply the proposed focus. Stop & clear or close the tool to release the camera. Opening the tool requires a secure context or loopback host. No microphone access is required for this feature.

Practice cues and templates should receive professional review before release. References include the [ACE library](https://www.acefitness.org/resources/everyone/exercise-library/) and [ACSM resistance training guidance](https://acsm.org/resistance-training-guidelines-update-2026/). [Pose model](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) and MediaPipe WASM assets are served locally. Keep the runtime files synchronized with the npm version.

## Community

Completed history entries count once per local day. A streak stays current until a full day is missed. The draft action adds text to the composer. Posting remains a separate choice.

## Local checks

Run the following from backend after starting PostgreSQL, API and frontend on 127.0.0.1 ports 55438, 8110 and 3100.

- .venv/Scripts/python.exe -m pytest tests
- .venv/Scripts/python.exe -m tests.form_browser
- .venv/Scripts/python.exe -m tests.audit_browser
- .venv/Scripts/python.exe -m tests.admin_browser
- .venv/Scripts/python.exe -m tests.business_browser

The accessibility scan covers 21 initial views at desktop size. The coach panel is expanded. See frontend/.review/axe.json after the test. The first pass found label-content-name-mismatch on /dashboard weekday buttons and /dashboard/admin reports. Updated accessible names include the visible date and reports count. Automated scans do not cover all dialogs, device combinations, keyboard use or screen readers.

## Release holds

Development-only origin aliases require insecure cookies and a configured loopback app origin. Other origins remain blocked. Production requires an exact HTTPS app origin, secure cookies, shared rate limiting, a reachable API instead of the local Next.js proxy and session lookup, durable PostgreSQL and private media storage. Do not upload local accounts, model caches, development secrets or user media. Review third-party assets, billing configuration, privacy notices, accessibility and provider credentials before publication.
