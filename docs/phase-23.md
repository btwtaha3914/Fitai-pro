# Phase 23 — Camera view and exercise-specific tracking

[Per-exercise results](phase-23-results.csv) · [Replay setup](phase-20.md)

## Recorded demonstrations

We estimated counts on 17 more sample sheets and replayed both versions on the same 85 scored clips. The added set includes arm movements, lunges and hip exercises. Labels cover complete repetitions only. The sample includes tuning clips and mostly short demonstrations.

| Sample | Phase 22 | Phase 23 |
| --- | ---: | ---: |
| Original 68 | 54/68 | 58/68 |
| Added 17 | 7/17 | 9/17 |
| Total exact matches | 61/85 | 67/85 |
| Total absolute error | 24 reps | 18 reps |
| Five single-frame loss patterns | 287/425 | 315/425 |
| Three two-frame burst patterns | 168/255 | 184/255 |

The eight patterns reuse the same 85 recordings. They remove about one fifth of the extracted poses while retaining their timestamps. On normal playback, Cable Crossover, Barbell Upright Row, Seated High Cable Row, Dumbbell Side Bend, Quadruped Glute Kickback and Lateral Lunge with Reach now match their labels. All earlier matches were retained.

## How it works

The app now uses the shoulder, elbow, hip or knee for more movements. A seated row that starts below the usual extension threshold requires a deeper measured bend to count. For supported side bends, face the camera so the tracker can use the line between your shoulders and the position of your hips. Reference feedback checks for a major change between side and frontal views before reporting a joint-angle difference. Unclear views can still go undetected.

## What remains

Eighteen of the 85 scored counts still differ. The other 58 replayed videos are unscored, and 873 catalogue entries have no recorded local replay. Some exercises measure time. Each exercise needs appropriate ground truth for its tracking mode. Independent, consented sessions with trainer-labelled fault intervals are needed to measure false cues, missed corrections and voice delay. These results do not measure accuracy across all gym users.

The CSV compares Phase 22 full counts (previous) with current counts (count), and reports every fifth sample dropped starting at sample four (dropped), horizontal reflection (mirrored) and percentage of visible samples (visible). Blanks indicate unavailable results. Timed entries require separate timer tests.

## Verification

Use the Phase 20 replay setup and run the Phase 22 test commands. The dropout suite generates the Phase 23 results and compares them with saved Phase 22 counts. Also run the following from frontend.

```powershell
node --experimental-strip-types tests/view-checks.mjs
```

The view checks pair frontal and side candidates selected by the same heuristic under test. The 2,032 paired checks verify cue routing across 1,016 entries. They do not independently validate camera classification. Further checks cover 9,144 signal and timing trials, 2,310 side and visibility cases and 3,016 simulated elbow changes.
