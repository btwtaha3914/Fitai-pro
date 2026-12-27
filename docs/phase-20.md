# Phase 20 tracking review

[Per-exercise results](phase-20-results.csv) cover 1,016 catalogue entries. A blank count means no recorded replay. Expected counts are estimates from 12-frame contact sheets. Old and count show the previous and revised counters. Visible gives the percentage of sampled frames with the tracked angle or required body landmarks visible. For timed movements use the timing tests, since the rep column does not measure duration.

## Observations

- The 861 rep movements, 90 holds and 65 activity entries each passed a standard synthetic trial at 6, 10 and 15 fps. The trials exercise mode selection and signal processing. They cannot establish whether a specific exercise produces the assumed signal.
- We replayed 143 local clips at six samples per second. On 54 clips used during development, exact count matches rose from 17 to 37. Total absolute error fell from 39 to 17 reps. This sample includes tuning clips and lacks independent ground truth. Replay approximates the live visibility checks.
- The remaining 89 clips have diagnostic counts only. No motion data was evaluated for 873 external demonstrations.
- Reference comparisons cover deviations in both directions, missing joints and close matches. Separate checks cover noise, short spikes, interrupted feedback, unilateral exercises and apparent asymmetry. A mobile-width simulation using a recorded squat counted one rep and transferred it to the workout. Speech dispatch was intercepted. Audible output and correction accuracy on real users remain unverified.
- Before using these results to estimate accuracy, collect independent labelled sessions with multiple camera angles, different tempos, partial reps and occlusion. Have a trainer annotate form faults and their timing. Measure false cues and missed cues separately.

## Reproduce locally

Start the frontend on port 3100 and API on 8110. From frontend with Edge and Playwright installed, run the following. Pose replay caches sampled frames in .review/phase20. Use a fresh cache for changed videos or pose models. The baseline counts are saved in tests/phase19-counts.json.

```powershell
node tests/pose-replay.mjs
node --experimental-strip-types tests/tracker-regression.mjs
node --experimental-strip-types tests/tracking.mjs
node --experimental-strip-types tests/motion_meter.mjs
node --experimental-strip-types tests/accuracy.mjs
```
