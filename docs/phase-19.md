# Phase 19 · Movement measurement

The local API returned 1,016 exercises at review time. The selector defaults to repetitions for 856, holds for 95 and visible activity time for 65. Override the mode for the actual set. Mode and side changes reset the estimate. This is configuration coverage. Each exercise has not been validated with real users.

## Use

Open a member exercise, choose Live form check, choose a side, then start the camera. Start from a stable position and return there after each rep. For a hold, get into position then reset the count. Time in Activity mode includes visible rest. Select Use for set in Live Workout to copy a compatible estimate of 1–60 reps or seconds into the current set. Confirm the number before finishing the set. This never automatically saves a workout.

Voice-enabled plans can announce estimated repetitions, ten-second intervals, camera and alignment prompts, and detected movement changes. Full guide narration takes precedence over automated cues. Browser speech support is required.

## Implementation and limits

351 movements default to a joint-based counter. A joint-based counter can preserve a cycle during gaps up to 950 ms. Ambiguous multi-person frames are excluded and sustained ambiguity over 350 ms discards the partial cycle. Bilateral knee exercises may use the other visible knee. Other repeated movements use normalized visible landmarks. The adaptive estimator watches for departure from a starting position and a return, with minimum timing and travel checks. Reference capture calibrates travel using robust sample ranges. Compare a trainer-approved repetition from the same angle. Large changes from earlier reps prompt a consistency check. A consistent motion is not proof of correct technique.

Hold timing pauses during loss of visibility or detected pose drift. Activity timing requires visible tracking but does not assess effort. Subtle finger and wrist motion, equipment-only motion, axial rotation, high speed, water, partial framing and body overlap can produce inaccurate results. A single camera cannot check grip force or cable tension. For these cases use the written or spoken guide and verify counts manually.

## Verification

Run node --experimental-strip-types tests/motion_meter.mjs and node --experimental-strip-types tests/tracking.mjs in frontend. They cover synthetic motion, missing frames, timers, range checks and mapping. The local catalog fixture does not include every server-side timing override. For a browser test with an existing squat clip, run .venv/Scripts/python.exe -m tests.tracking_browser from backend. Voice output is mocked. No deployment.
