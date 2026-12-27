# Workout planning and live training

Open /dashboard/workout-plans. Generate a rolling seven-day preview, then save it to the calendar. Load a date into the editor to modify a session and choose Update from editor to write the changes back. Save a copy stores a reusable template. Scheduled workouts appear on the overview for their local date. Missed sessions offer a move to the next eligible day within four weeks. No extra sets are added.

The local content-based recommender compares each eligible exercise with the three most similar movements across the ten most recent workouts. It scores muscle, modality, equipment and movement matches alongside goals and name preferences. Without history the planner uses explicit preferences and catalog defaults. It rotates splits and rewards variety. Duration estimates use a two-minute budget per set. Equipment relies on catalog labels. Limitations are reminders for review, not clinical screening. No external language model is called.

Live mode records one row per completed set including actual reps or seconds. Pause to substitute the remaining sets. Enable voice in a supported browser for the last three seconds of a rest or timed set. Leaving the page ends an unfinished session.

Account storage uses the existing training plan JSON with up to 50 templates and 100 scheduled dates, one session per date. History displays the last 30 completions. Sign in to access the planner. Test with node tests/planner.mjs from frontend and python -m pytest tests/test_auth.py from backend with the project virtual environment.
