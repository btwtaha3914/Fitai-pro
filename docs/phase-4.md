# Anatomy and virtual instructor

Visit /anatomy for the two public maps. Sign in and open /dashboard/muscle-anatomy for 3D. Drag the model, use the view buttons or choose a muscle in the list. The layer control switches between superficial, deep, all and focused views. Focus retains the skeleton and highlights the chosen muscle. The adult male 3D mesh and the two illustrated 2D maps are different assets. A 2D map or the picker can be used without WebGL. Regional exercise recommendations come from the current Phase 3 index. Subdivision highlighting is anatomical and does not imply the database has subdivision-level targeting.

Member exercise details and live workouts offer a virtual instructor. Primary regions appear in orange and supporting regions in lime. Local video and animated demonstrations offer quarter, half, three-quarter and normal speeds. Embedded tutorials use their provider's speed menu where available. The 3D demo tab is available on the seeded Dumbbell Curl, Calf Raise and Dumbbell Lateral Raise while the associated local demonstration is retained. Each has a front, side and rear camera, playback controls, optional recorded cue and transcript. Sound cues were created with OpenAI Sound, checked by listening and split into three 10-second mono WAV files. The original chair stretch is a separate rendered video. Illustrations are educational and have no camera or posture verification features.

## Attribution and sources

[Écorché](https://github.com/Charleeh/ecorche), CC BY-SA 4.0. Based on BodyParts3D, © The Database Center for Life Science, CC BY 4.0, and Z-Anatomy by Gauthier Kervyn, CC BY-SA 4.0. The unmodified compressed mesh, structure list, [full credits](../frontend/public/anatomy/ATTRIBUTION.md) and [license](../frontend/public/anatomy/CC-BY-SA-4.0.txt) ship with the viewer. Display colors and fitness group assignments are applied at runtime. The model is illustrative and does not cover individual anatomical variation.

Anatomical reference material includes OpenStax Anatomy and Physiology 2e [muscular system](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-chapter-review), [upper limbs](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs) and [lower limbs](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-6-appendicular-muscles-of-the-pelvic-girdle-and-lower-limbs).

## Verification

Run node tests/atlas.mjs from frontend against port 3100. For map, streams and check scripts set TEST_URL to http://127.0.0.1:3100. Browser checks use Edge and save temporary 3D views to .review.
