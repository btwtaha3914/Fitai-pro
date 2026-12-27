# Member nutrition and meal planning

Run the backend migration through 006_meals with alembic upgrade head. Open /dashboard/nutrition after signing in. The private /api/v1/meal-board API stores preferences, favorites and calendar together per account. Each save checks the revision to detect an edit from another browser tab. The existing date-based diary and hydration API stays separate.

The plan shows energy, protein, carbohydrate and fat estimates for the recipes assigned to the selected date. One calendar entry represents one portion. Changing recipe portions scales preparation quantities only. Daily suggestions fill empty slots, prioritizing favorites. Weekly suggestions rotate eligible recipes and preserve existing entries. The grocery list totals the ingredient weights for the displayed Monday–Sunday week. Checkmarks are temporary. Prepared food weights may differ from purchase weights. Diary entries remain manual. Copying planned meals fills only blank fields and still requires Save diary.

The catalog uses 59 entries from [USDA FoodData Central SR Legacy, April 2018](https://fdc.nal.usda.gov/download-datasets/). Each food stores NDB number, FDC ID, description and values per 100 g for nutrient IDs 1008, 1003, 1005, 1004, 1079, 1087, 1089, 1092 and 1162. Preparation state matters. Calculations scale the reference values by listed grams and round after summing. Missing values display as a dash. The 24 recipe combinations are original examples.

Filters use explicit ingredient tags for the [FDA major allergen groups](https://www.fda.gov/consumers/consumer-updates/have-food-allergies-read-label) and individual food exclusions. They do not certify product safety or account for cross-contact, substitutions or every packaged ingredient. Review labels. Conflicting saved meals are flagged and excluded from suggestions, planned totals and shopping. General education references [MedlinePlus nutrition](https://medlineplus.gov/nutrition.html).

Verification uses backend/tests/test_auth.py and frontend/tests/nutrition.mjs. Run the browser test from frontend against port 3100. The anatomy test also reports the URL of any missing resources.
