# Phase 25 release checks

The 1,016 exercise profiles have automated coverage. Only 85 labelled recordings were scored for rep counts. Default tracking matched 74. Optional Motion assist matched 80. Background motion and camera movement can cause false counts, so leave it off by default.

Remaining mismatches include Stability Ball Dumbbell Press, Pec Deck Fly, Concentration Curl, Barbell Bent-Over Row and Straight-Arm Pulldown. See [results](phase-25-results.csv) and [pose data](phase-25-pose.csv).

## Trainer review

Obtain consent before collecting sessions. Use an anonymous session reference. Have a qualified trainer independently count completed reps, compare with the app, and record the form cue and any correction in Reviews. Record the revision and review decision. Retest corrections on separate sessions before publication. No real-user or trainer validation is claimed yet.

Posterior Tibialis Stretch and Spinal Stretch still need exact demonstration matches.

## Production

Run `node deployment/prepare.mjs` at the project root. Link the printed directory to fitai-pro under taha-abbas-projects. Connect a fresh production PostgreSQL DATABASE_URL and verify the production domain before promotion. The API migrates an empty database on startup. Local accounts and media are excluded. Configure Stripe separately before offering live checkout. Video uploads require persistent storage.
