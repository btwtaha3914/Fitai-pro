# Phase 21 — Camera tracking

[Results for all 1,016 entries](phase-21-results.csv) • [Replay setup](phase-20.md)

## Recorded movement

We replayed 143 local demonstration clips using cached poses sampled at six frames per second. Expected counts are visual estimates from 12-frame contact sheets, mostly single reps. The assessment includes tuning clips and cannot estimate accuracy for people exercising in a gym.

| Sample | Phase 20 exact | Phase 21 exact | Total absolute error before → after |
| --- | ---: | ---: | ---: |
| Previously scored | 37/54 | 42/54 | 17 → 12 |
| Newly scored | 8/14 | 9/14 | 6 → 5 |
| Combined | 45/68 | 51/68 | 23 → 17 |

Dumbbell Curl, Standing Cable Curl, Chest-Supported Dumbbell Row, Pendlay Row, Barbell Hip Thrust and Curtsy Lunge now match the visual estimates. All 45 earlier matches were retained. Seventeen counts remain off. Another 75 clips have diagnostic results only. The other 873 entries lack locally replayable clips.

In the CSV, previous and count give Phase 20 and Phase 21 estimates. Blank values indicate missing measurements. For joint-based counters, visible measures the percentage of single-person samples where either side showed the joint. For general motion it measures full-body visibility. Timed entries are assessed separately.

## Frame-loss sensitivity

Mirroring landmark coordinates horizontally (mirrored column) preserved all 143 counts. Dropping every fifth pose sample starting at the fourth (dropped column) changed nine counts and reduced exact matches from 51 to 45 of 68. These perturbations exercise the counter after pose extraction. They do not measure camera inference under low light or motion blur.

## How to use it

The coach gives form cues for the selected side. Automatic joint counting takes the larger completed count from the two sides, so a synchronized movement counts once. Coupled knee movements use the more visible knee to handle intermittent occlusion. For sets on one side, select that side and disable automatic counting before starting. Changing this setting resets the count. Alternating sides can undercount if your goal is total individual limb actions. The 482 repetition entries in guide mode still use general movement signals. Reference matching and timed modes have separate logic.

## Form feedback

Of 5,361 single-person samples, 3,488 had a clear elbow and at least two other reference angles. In 3,016 of these we could simulate a large elbow change by reflecting the wrist across the elbow while retaining usable geometry. All 3,016 low-visibility variants withheld the correction and all 3,016 clear variants produced an elbow cue after persistence checks. Seven single-frame position checks appeared both before and after on the unmodified recordings. No trainer-labelled fault intervals were available. These tests cannot measure real-world form accuracy or speech quality.

## Reproduce

Use the local setup linked above. From frontend run the Phase 20 test commands, then run `node --experimental-strip-types tests/field-checks.mjs`. The accuracy script now writes the Phase 21 CSV and reads saved Phase 20 counts. The extra suite covers 2,244 side selection, visibility and crowd trials for 374 joint profiles. From backend run `.venv/Scripts/python.exe -m tests.tracking_browser` for the camera simulation.

Independent testing still requires consented recordings of multiple users, including negative examples and longer sets. Annotate timestamps for valid reps and form faults before tuning, then compare missed counts, false cues and cue delay separately by exercise and camera view.
