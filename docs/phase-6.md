# Fitness companion

Open /dashboard/ai-fitness-coach. The coach uses [MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2) locally for semantic routing, with explicit intent rules and curated responses. It is a bounded retrieval assistant, not an open-ended generative model. It needs no API key. Prompts and inference are in backend/app/coach_model.py. Without the model the interface indicates keyword mode.

From backend with the project virtual environment active, install requirements.txt, run python setup_coach.py and python -m alembic upgrade head, then restart the API. Model files are verified against pinned hashes. No chat text goes to an external model provider. Dictation may use a browser speech service. It requires microphone permission and inserts editable text before submission. Browser voice support varies.

The last 20 exchanges are stored in the signed-in account. Clearing removes this history. The API uses the existing origin check, required authenticated session, 600-character input cap and shared 20-request-per-minute development throttle. Use a shared limiter for multi-worker deployments. Account progress compares two seven-day periods using database timestamps. Exercise matching uses catalog labels, equipment and experience. Session drafts, swaps and calendar suggestions require user action. Review limitations and allergies independently.

References include the [Mayo Clinic strength training guide](https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/strength-training/art-20046670) and [USDA MyPlate](https://www.myplate.gov/). Anatomy text follows the existing project anatomy guide.

Run python -m pytest tests/test_auth.py in backend. Run node tests/coach.mjs and node tests/coach-voice.mjs from frontend against port 3100. The voice test substitutes browser speech APIs and does not capture a microphone.
