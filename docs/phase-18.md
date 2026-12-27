# Phase 18 · Full-body camera guide

## How to use

Sign in as a member and open Exercise Library, choose a movement and expand Live form check. Live Workout and the four-exercise coach include the same tracker. Use Start tracking, allow camera access and choose the side closest to the camera. Keep a single person in frame with the entire body visible. For spoken guidance, use a membership with voice access. Read full guide sequences the available steps, common mistakes and safety notes. Voice output depends on browser support.

Use a fixed side view. The orange side is selected and teal is the opposite side. A dash indicates an unavailable measurement. Use a trainer-checked reference, not an arbitrary starting position. Save reference pose compares a single held position. Capture reference movement holds eight seconds of joint positions and compares the closest matching sample. This is not a check of the speed, range, sequence or completeness of the movement. Follow professional guidance rather than forcing a reference angle.

## Coverage and limits

The camera estimates 33 landmarks using the local MediaPipe model. It calculates visible shoulder, elbow, hip, knee and ankle angles on each side in the image plane. Occlusion, foreshortening, camera movement and perspective can make the estimates wrong. Feedback is suppressed for missing landmarks. The rules are heuristics, not validated assessments. The camera does not measure grip pressure, equipment settings, resistance, internal joint rotation, breathing or pain.

The 1,016 catalog records have guide steps, common mistakes and safety notes. Every member exercise guide receives the tracker independently of the availability of a video. In the bundled catalog, 351 entries have a repetition heuristic and two additional entries have a plank check. Hip alignment, arm drift and elbow-bend prompts cover a subset of these. The other 663 use framing guidance and optional reference comparison. Repetition estimates are separate from workout logging. Changing sides clears the reference and counter. Camera frames are processed locally. Stop, close the panel or leave the tab to release the stream and discard reference landmarks. The browser speech engine handles text only.

## Reproducing checks

- From frontend run node --experimental-strip-types tests/tracking.mjs for geometry, confidence, rep counting and reference matching.
- From backend with services running, use .venv/Scripts/python.exe -m tests.tracking_browser for a temporary Premium member and a simulated camera. The test plays the existing squat clip as camera input. Speech dispatch is mocked. A physical camera and audible voice were not tested.
- A production frontend build is a compilation check only. This release remains local.
