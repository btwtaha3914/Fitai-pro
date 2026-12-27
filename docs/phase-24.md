# Phase 24 — Personal range calibration

[All 1,016 results](phase-24-results.csv) · [Recording setup](phase-20.md)

## Using the camera

Choose Repetitions, select the side nearest the camera and choose Capture reference movement. During the eight-second capture, pause briefly in the starting position, perform one complete trainer-checked rep and finish where you started. Use the same camera position for the set. The tracker identifies the measurement it learned. If the example is incomplete or unclear, it keeps standard counting or asks for another capture. Clear reference removes the example. Stopping the camera also clears session calibration.

The calibration uses robust starting and ending positions, visible sample coverage, sustained movement and a preferred joint where available. Confirmed reps adjust the estimated range within 92–110% of the demonstrated span and the starting point within 7% of that span. These limits are implementation heuristics. A camera angle change or multiple people can interrupt the count. Timed holds and activities keep their timers.

## Results without personal calibration

The default counter now checks an additional movement signal on selected exercises. It takes the larger of the two cumulative counts to avoid adding the same rep twice. The six recovered matches were Chest Dip, Incline Dumbbell Reverse Fly, Dumbbell Tricep Kickback, Chin-Up, Glute Bridge and Hip Abduction Machine.

| Test | Phase 23 | Phase 24 |
| --- | ---: | ---: |
| Exact matches on the 85 labelled recordings | 67 | 73 |
| Total absolute error in reps | 18 | 12 |
| Five single-frame loss patterns | 315/425 | 340/425 |
| Three burst loss patterns | 184/255 | 199/255 |

The same clips were used in development. The eight dropout patterns remove roughly one fifth of pose samples. The CSV compares Phase 23 (previous) to Phase 24 (count). Dropped removes every fifth sample starting at sample four. Mirrored reflects horizontal coordinates. Blank counts indicate missing video replay data. Timer performance is assessed separately.

## Remaining misses

Stability Ball Dumbbell Press, Pec Deck Fly, Dumbbell Fly, Machine Reverse Fly, EZ Bar Skullcrusher, Seated Overhead Dumbbell Extension, Concentration Curl, Barbell Bent-Over Row, Straight-Arm Pulldown, Barbell Ab Rollout, Lying Leg Curl and Glute-Ham Raise remain off by one rep each. The tracker found no person in 44 of 44 Lying Leg Curl frames. In the Pec Deck Fly recording, 10 of 26 frames had multiple detections. These cases need clearer footage or a separately validated pose model.

## Verification and limits

Run the [Phase 23 checks](phase-23.md) and `node --experimental-strip-types tests/calibration.mjs` from frontend. The latter exercises 3,048 synthetic calibration scenarios across the catalogue, including partial reps, long gaps and short bursts. Of the available recordings, 41 met the offline reference selection criteria and 37 produced at least one count when replayed against themselves. This diagnostic cannot measure accuracy on an independent session. The live camera also checks capture interruptions. The other 58 unlabelled local recordings and 873 exercises without local pose data still need evaluation. Real users performing separate reference and test sets are needed to measure personal calibration accuracy.

## Browser check

The barbell squat simulation used standard counting and passed camera recovery, voice dispatch and workout transfer. With CALIBRATION_TEST set to wall, the second browser run learned knee range from the Stability Ball Wall Squat and counted one subsequent repetition. Both tests use recorded camera streams and intercepted speech. Run the backend module tests.tracking_browser with the local app and API running.
