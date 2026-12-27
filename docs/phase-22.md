# Phase 22 — Frame loss and camera recovery

[Per-exercise results](phase-22-results.csv) · [Recording setup](phase-20.md)

## Results

The same 68 visually scored clips were replayed at six pose samples per second. Dropouts remove samples after pose extraction and keep the original timestamps. Exact matches compare estimated and visually labelled rep counts.

| Samples removed | Phase 21 matches | Phase 22 matches | Total absolute error before → after |
| --- | ---: | ---: | ---: |
| None | 51/68 | 54/68 | 17 → 14 |
| Every fifth, starting with sample four | 45/68 | 50/68 | 24 → 18 |
| Every fifth, all five offsets | 233/340 | 252/340 | 109 → 88 |
| Two consecutive samples per ten, three offsets | 137/204 | 146/204 | 68 → 59 |

The second row is included in the third. Together the last two rows cover 544 replays of 68 clips. These clips informed tuning. They do not give an independent estimate of accuracy across users or exercises. Fourteen counts still disagree with the labels even without frame loss. The other 75 local recordings lack labels and 873 external entries lack local pose data.

CSV columns previous and count compare full-sample rep counts across versions. Dropped uses the single pattern in row two. Mirrored reflects horizontal coordinates. Visible is the percentage of samples with a visible counting joint or the general full-body visibility check. Blanks indicate unavailable measurements. Timed holds and activity entries are checked separately.

## What changed

A measured turnaround can use a nearby sample to confirm it. A controlled return with sufficient travel can finish slightly short of the threshold. The general movement counter reduces smoothing delay on a measured return after a short gap. Corrections require at least three observations spanning 650 ms. A gap above 500 ms resets the cue history. After 950 ms without a fresh camera timestamp, the live tracker clears stale measurements, stops live cues and waits for motion to resume. Completed reps remain available.

## Verification

After the local pose cache is available, run the following from frontend.

```powershell
node --experimental-strip-types tests/tracking.mjs
node --experimental-strip-types tests/motion_meter.mjs
node --experimental-strip-types tests/tracker-regression.mjs
node --experimental-strip-types tests/field-checks.mjs
node --experimental-strip-types tests/dropouts.mjs
```

The 9,144 timing and signal trials cover 1,016 entries at three frame rates under three sampling patterns. A separate suite tests interrupted corrections and simulated errors on recorded landmarks. The mobile browser test in backend tests.tracking_browser paused and resumed a recorded camera stream and checked that the count stayed fixed while paused. It also verified set transfer and intercepted speech dispatch. Audible quality and real form errors still require independent trainer-labelled sessions.
