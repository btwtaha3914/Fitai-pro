"use client";
import { useMembership, Locked } from "./Membership";
import { useState, useEffect, useRef } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Heart,
  Droplets,
  BookOpen,
  ShoppingBasket,
  SlidersHorizontal,
  Utensils,
  Search,
  Plus,
  X,
} from "lucide-react";
import { DiaryPanel } from "./Tracking";
import { day } from "./Planner";
const slots = ["breakfast", "lunch", "dinner", "snack"];
type Food = {
  id: number;
  fdc: string;
  name: string;
  description: string;
  values: (number | null)[];
  allergen: string;
};
type Recipe = {
  published: boolean;
  key: string;
  slot: string;
  title: string;
  minutes: number;
  steps: string;
  tags: string[];
  ingredients: { id: number; grams: number }[];
};
type Board = {
  revision: number;
  diet: string;
  allergies: string[];
  avoid: number[];
  favorites: string[];
  calendar: Record<string, Record<string, string>>;
};
type Data = {
  board: Board;
  foods: Food[];
  recipes: Recipe[];
  allergens: string[];
};
const macros = [
  "Energy",
  "Protein",
  "Carbs",
  "Fat",
  "Fiber",
  "Calcium",
  "Iron",
  "Potassium",
  "Vitamin C",
];
const unit = (i: number) => (i === 0 ? "kcal" : i < 5 ? "g" : "mg");
const dateLabel = (
  d: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) => new Date(d + "T12:00").toLocaleDateString("en-US", options);
const change = <T,>(a: T[], v: T) =>
  a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
const api = "/api/v1/meal-board";
const info = [
  [
    "Protein",
    "Protein provides amino acids used to build and repair tissues. Try lentils, beans, tofu, eggs or fish.",
  ],
  [
    "Carbohydrates",
    "Carbohydrates provide energy. Whole grains, beans, vegetables and fruit also offer fiber.",
  ],
  [
    "Fats",
    "Fats supply energy and help the body absorb vitamins A, D, E and K. Avocado and olive oil are sources of unsaturated fats.",
  ],
  [
    "Vitamins",
    "Different produce brings different vitamins. Vitamin C in citrus and peppers helps the body absorb iron from plant foods.",
  ],
  [
    "Minerals",
    "Calcium supports bones and teeth. Iron helps carry oxygen in blood. Potassium supports muscles and nerves.",
  ],
  [
    "Hydration",
    "Keep water nearby and drink regularly. Needs vary with activity, weather and individual circumstances. Use the same glass size for consistent logging.",
  ],
];
function values(items: { food: Food; grams: number }[]) {
  return macros.map((_, i) =>
    items.some((x) => x.food.values[i] === null)
      ? "—"
      : Number(
          items
            .reduce((n, x) => n + (x.food.values[i]! * x.grams) / 100, 0)
            .toFixed(i === 0 ? 0 : 1),
        ),
  );
}
function Facts({ numbers }: { numbers: (number | string)[] }) {
  return (
    <div className="foodFacts">
      {numbers.map((n, i) => (
        <span key={i}>
          {macros[i]}
          <strong>
            {n} {n === "—" ? "" : unit(i)}
          </strong>
        </span>
      ))}
    </div>
  );
}
function Plate() {
  return (
    <svg className="plateArt" aria-hidden="true" viewBox="0 0 300 300">
      <circle cx="150" cy="150" r="146" fill="#0c1414" />
      <circle
        cx="150"
        cy="150"
        r="137"
        stroke="#49534c"
        fill="#232c28"
        strokeWidth="3"
      />
      <circle cx="150" cy="150" r="116" fill="#101b17" />
      {Array.from({ length: 64 }, (_, i) => (
        <ellipse
          key={i}
          cx={150 + Math.cos(i * 2.4) * Math.sqrt(i) * 12}
          cy={150 + Math.sin(i * 2.4) * Math.sqrt(i) * 12}
          rx="17"
          ry="25"
          transform={
            "rotate(" +
            i * 41 +
            " " +
            (150 + Math.cos(i * 2.4) * Math.sqrt(i) * 12) +
            " " +
            (150 + Math.sin(i * 2.4) * Math.sqrt(i) * 12) +
            ")"
          }
          fill={["#376123", "#70a133", "#93b438", "#45772b"][i % 4]}
          stroke="#234521"
        />
      ))}
      {Array.from({ length: 32 }, (_, i) => (
        <circle
          key={i}
          cx={182 + Math.cos(i * 2.4) * Math.sqrt(i) * 10}
          cy={105 + Math.sin(i * 2.4) * Math.sqrt(i) * 9}
          r="9"
          fill={i % 2 ? "#ebc77b" : "#d79c49"}
          stroke="#b9823e"
          strokeWidth="2"
        />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <g
          key={i}
          transform={
            "translate(" + (76 + i * 16) + " " + (81 + (i % 2) * 40) + ")"
          }
        >
          <circle r="20" fill="#e94925" stroke="#a52c13" strokeWidth="3" />
          <path d="M-12 0Q0 -10 12 0Q0 12 -12 0" fill="#ff9770" />
        </g>
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          transform={"translate(" + 12 * i + " " + -i * 5 + ")"}
          d="M85 185Q112 245 176 214Q118 223 106 172Z"
          fill="#cbda66"
          stroke="#76a234"
          strokeWidth="4"
        />
      ))}
      <g transform="rotate(-22 160 160)">
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={119 + i * 24}
            y="146"
            width="23"
            height={74 - i * 6}
            rx="9"
            fill="#ec8651"
            stroke="#ffa973"
            strokeWidth="3"
          />
        ))}
      </g>
    </svg>
  );
}
export function Nutrition() {
  const { can } = useMembership();
  const [data, load] = useState<Data | null>(null),
    [message, tell] = useState("Loading your meal plan…"),
    [pending, wait] = useState(false);
  const [date, pick] = useState(day()),
    [water, drink] = useState(0),
    [dirty, mark] = useState(false),
    [saving, savingDiary] = useState(false);
  const [tab, go] = useState("Recipes"),
    [slot, filter] = useState("All"),
    [query, search] = useState(""),
    [favorites, star] = useState(false),
    [grams, weigh] = useState(100),
    [foodId, inspect] = useState(0),
    [chosen, view] = useState<Recipe | null>(null),
    [servings, scale] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null),
    library = useRef<HTMLElement>(null);
  useEffect(() => {
    const c = new AbortController();
    fetch(api, { signal: c.signal, cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        load(d);
        tell("");
      })
      .catch(() => {
        if (!c.signal.aborted) tell("Meal plan unavailable. Reload to retry.");
      });
    return () => c.abort();
  }, []);
  if (!data) return <p role="status">{message}</p>;
  const { board, foods, recipes, allergens } = data;
  const food = (id: number) => foods.find((x) => x.id === id)!;
  const recipe = (key: string) => recipes.find((r) => r.key === key);
  const allowed = (f: Food) =>
    !board.avoid.includes(f.id) &&
    !board.allergies.includes(f.allergen) &&
    !(board.diet !== "Any" && f.id === 5064) &&
    !(
      ["Vegetarian", "Vegan"].includes(board.diet) &&
      ["Fish", "Shellfish"].includes(f.allergen)
    ) &&
    !(
      board.diet === "Vegan" &&
      (["Milk", "Egg"].includes(f.allergen) || f.id === 19296)
    );
  const permits = (r: Recipe) =>
    r.ingredients.every((i) => allowed(food(i.id)));
  const options = recipes.filter((r) => r.published && permits(r));
  const planned = board.calendar[date] || {};
  const plannedTitles: Record<string, string> = {};
  for (const m of slots) {
    const r = recipe(planned[m]);
    if (r && permits(r)) plannedTitles[m] = r.title;
  }
  const total = (rs: Recipe[]) =>
    values(
      rs.flatMap((r) =>
        r.ingredients.map((i) => ({ food: food(i.id), grams: i.grams })),
      ),
    );
  const selected = recipes
    .filter(permits)
    .filter((r) => planned[r.slot] === r.key);
  const amounts = total(selected);
  const weekday = (new Date(date + "T12:00").getDay() + 6) % 7;
  const dates = Array.from({ length: 7 }, (_, i) =>
    day(i - weekday, new Date(date + "T12:00")),
  );
  const shopping = new Map<number, number>();
  for (const d of dates)
    for (const key of Object.values(board.calendar[d] || {})) {
      const r = recipe(key);
      if (r && permits(r))
        for (const i of r.ingredients)
          shopping.set(i.id, (shopping.get(i.id) || 0) + i.grams);
    }
  async function save(patch: Partial<Board>, success: string) {
    if (pending) return;
    wait(true);
    tell("Saving…");
    try {
      const res = await fetch(api, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...board, ...patch }),
      });
      if (!res.ok) {
        tell(
          res.status === 409
            ? "Another tab changed this plan. Reload before editing."
            : "Could not save. Check your filters and try again.",
        );
        return;
      }
      const saved = await res.json();
      load((old) => old && { ...old, board: saved });
      tell(success);
    } catch {
      tell("Connection failed. Your changes were not saved.");
    } finally {
      wait(false);
    }
  }
  function schedule(s: string, key?: string) {
    if (
      key &&
      planned[s] &&
      planned[s] !== key &&
      !confirm("Replace the planned " + s + "?")
    )
      return;
    const next = { ...planned };
    if (key) next[s] = key;
    else delete next[s];
    const calendar = { ...board.calendar, [date]: next };
    if (!Object.keys(next).length) delete calendar[date];
    dialog.current?.close();
    void save(
      { calendar },
      key ? "Meal scheduled for " + dateLabel(date) : "Meal removed",
    );
  }
  function fill(days: string[]) {
    const calendar = { ...board.calendar };
    let n = 0;
    for (const d of days) {
      const meals = { ...calendar[d] };
      for (const s of slots) {
        const list = options
          .filter((r) => r.slot === s)
          .sort(
            (a, b) =>
              Number(board.favorites.includes(b.key)) -
              Number(board.favorites.includes(a.key)),
          );
        if (!meals[s] && list.length) {
          meals[s] =
            list[
              days.length === 1
                ? 0
                : (dates.indexOf(d) + slots.indexOf(s)) % list.length
            ].key;
          n++;
        }
      }
      if (Object.keys(meals).length) calendar[d] = meals;
    }
    if (n) void save({ calendar }, n + " meals added. Existing choices kept.");
    else
      tell(
        "No matching empty slots. Review your filters or remove a planned meal.",
      );
  }
  function changeDay(d: string) {
    if (
      saving ||
      date === d ||
      (dirty && !confirm("Discard unsaved diary changes?"))
    )
      return;
    pick(d);
    drink(0);
    mark(false);
    tell("");
  }
  function browse(t: string, s = "All") {
    go(t);
    search("");
    filter(s);
    star(false);
    library.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  function open(r: Recipe) {
    scale(1);
    view(r);
    dialog.current?.showModal();
  }
  const find = (s: string) =>
    s.toLowerCase().includes(query.toLowerCase().trim());
  const results = options.filter(
    (r) =>
      (slot === "All" || slot === r.slot) &&
      (!favorites || board.favorites.includes(r.key)) &&
      find(r.title + " " + r.ingredients.map((x) => food(x.id).name).join(" ")),
  );
  const filtered = foods.filter(
    (f) => allowed(f) && find(f.name + " " + f.description),
  );
  const current = filtered.find((f) => f.id === foodId) || filtered[0];
  return (
    <div className="kitchen">
      {can("meals") ? (
        <>
          <section className="foodHero">
            <div>
              <div className="eyebrow">
                {dateLabel(date, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </div>
              <h2>
                On your <em>plate.</em>
              </h2>
              <p>
                {selected.length} of 4 meals planned ·{" "}
                {board.diet === "Any" ? "All diets" : board.diet}
              </p>
              <div className="macroBand">
                {["kcal", "g protein", "g carbs", "g fat"].map((t, i) => (
                  <span key={t}>
                    <b>{amounts[i]}</b>
                    {t}
                  </span>
                ))}
              </div>
              <small>
                Estimated for planned portions only. Filtered meals and diary
                notes are excluded.
              </small>
              <div className="foodActions">
                <button
                  className="btn"
                  disabled={pending}
                  onClick={() => fill([date])}
                >
                  Suggest my day
                </button>
                <a className="chip" href="#diary">
                  <Droplets size={16} />
                  {water} glasses
                </a>
              </div>
            </div>
            <Plate />
          </section>
          <details className="foodPrefs">
            <summary>
              <SlidersHorizontal size={18} /> Food preferences & allergy filters
              · {board.allergies.length + board.avoid.length} excluded
            </summary>
            <fieldset disabled={pending}>
              <label>
                Eating preference
                <select
                  value={board.diet}
                  onChange={(e) =>
                    save({ diet: e.target.value }, "Preference saved")
                  }
                >
                  {["Any", "Vegetarian", "Vegan", "Pescatarian"].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <p>Exclude ingredients containing these allergens</p>
              <div className="foodActions">
                {allergens.map((x) => (
                  <button
                    className="chip"
                    key={x}
                    aria-pressed={board.allergies.includes(x)}
                    onClick={() =>
                      save(
                        { allergies: change(board.allergies, x) },
                        "Allergy filters saved",
                      )
                    }
                  >
                    {x}
                  </button>
                ))}
              </div>
              <label>
                Other foods to avoid
                <select
                  value=""
                  onChange={(e) =>
                    save(
                      { avoid: [...board.avoid, +e.target.value] },
                      "Food excluded",
                    )
                  }
                >
                  <option value="" disabled>
                    Choose ingredient
                  </option>
                  {foods
                    .filter((x) => !board.avoid.includes(x.id))
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </label>
              <div className="foodActions">
                {board.avoid.map((id) => (
                  <button
                    key={id}
                    className="chip"
                    onClick={() =>
                      save(
                        { avoid: change(board.avoid, id) },
                        "Exclusion removed",
                      )
                    }
                  >
                    {food(id).name} ×
                  </button>
                ))}
              </div>
              <p>
                Filters use listed ingredients only. Check packaging and
                cross-contact risks, especially for breads, sauces and prepared
                foods.{" "}
                <a href="https://www.fda.gov/consumers/consumer-updates/have-food-allergies-read-label">
                  FDA allergy guidance
                </a>
              </p>
            </fieldset>
          </details>
          <p role="status" className="foodMessage">
            {message}
          </p>
          <section className="foodCard">
            <div className="foodRow">
              <h3>Meal calendar</h3>
              <div className="foodActions">
                <button
                  aria-label="Previous week"
                  onClick={() => changeDay(day(-7, new Date(date + "T12:00")))}
                >
                  <ChevronLeft />
                </button>
                <button onClick={() => changeDay(day())}>Today</button>
                <button
                  aria-label="Next week"
                  onClick={() => changeDay(day(7, new Date(date + "T12:00")))}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
            <p>
              {dateLabel(dates[0])} –{" "}
              {dateLabel(dates[6], {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </p>
            <div className="mealWeek">
              {dates.map((d) => (
                <button
                  key={d}
                  aria-label={d}
                  aria-pressed={date === d}
                  onClick={() => changeDay(d)}
                >
                  <small>{dateLabel(d, { weekday: "short" })}</small>
                  <strong>{Number(d.slice(-2))}</strong>
                  <span>
                    {slots.map((s) => (
                      <i
                        key={s}
                        className={board.calendar[d]?.[s] ? "filled" : ""}
                      />
                    ))}
                  </span>
                </button>
              ))}
            </div>
            <div className="mealSlots">
              {slots.map((s) => {
                const r = recipe(planned[s]);
                return (
                  <div key={s}>
                    <small>{s}</small>
                    {r ? (
                      <>
                        <button className="slotTitle" onClick={() => open(r)}>
                          {r.title}
                        </button>
                        {permits(r) ? (
                          <span>{total([r])[0]} kcal</span>
                        ) : (
                          <strong role="alert">Conflicts with filters</strong>
                        )}
                        <div className="foodActions">
                          <button onClick={() => browse("Recipes", s)}>
                            Replace
                          </button>
                          <button
                            aria-label={"Remove " + s}
                            disabled={pending}
                            onClick={() => schedule(s)}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        className="slotTitle"
                        onClick={() => browse("Recipes", s)}
                      >
                        <Plus size={16} /> Choose {s}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="foodActions">
              <button
                className="chip"
                disabled={pending}
                onClick={() => fill(dates.filter((d) => d >= day()))}
              >
                <CalendarDays size={16} />
                Fill remaining week
              </button>
              <button className="chip" onClick={() => browse("Shopping list")}>
                <ShoppingBasket size={16} />
                Shopping list
              </button>
            </div>
          </section>
          <section ref={library} className="foodCard foodLibrary">
            <div className="foodActions">
              {["Recipes", "Food library", "Learn", "Shopping list"].map(
                (t) => (
                  <button
                    key={t}
                    className="chip"
                    aria-pressed={tab === t}
                    onClick={() => browse(t)}
                  >
                    {t}
                  </button>
                ),
              )}
            </div>
            {["Recipes", "Food library"].includes(tab) && (
              <label className="foodSearch">
                <Search size={17} />
                <input
                  type="search"
                  aria-label="Search ingredients or recipes"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Search ingredients or recipes"
                />
              </label>
            )}
            {tab === "Recipes" ? (
              <>
                <div className="foodActions">
                  {["All", ...slots].map((s) => (
                    <button
                      className="chip capitalize"
                      key={s}
                      aria-pressed={slot === s}
                      onClick={() => filter(s)}
                    >
                      {s}
                    </button>
                  ))}
                  <button
                    className="chip"
                    aria-pressed={favorites}
                    onClick={() => star(!favorites)}
                  >
                    <Heart size={15} />
                    Favorites
                  </button>
                </div>
                <p>
                  For {dateLabel(date)} · One portion per recipe. Times assume
                  listed cooked ingredients are ready.
                </p>
                <div className="recipeGrid">
                  {results.map((r) => (
                    <div className="dish" key={r.key}>
                      <div className="foodRow">
                        <small>
                          {r.slot} · {r.minutes} min
                        </small>
                        <button
                          aria-label={"Favorite " + r.title}
                          disabled={pending}
                          aria-pressed={board.favorites.includes(r.key)}
                          onClick={() =>
                            save(
                              { favorites: change(board.favorites, r.key) },
                              "Favorites updated",
                            )
                          }
                        >
                          <Heart
                            size={18}
                            fill={
                              board.favorites.includes(r.key)
                                ? "currentColor"
                                : "none"
                            }
                          />
                        </button>
                      </div>
                      <button onClick={() => open(r)} className="dishTitle">
                        {r.title}
                      </button>
                      <p>
                        {total([r])[0]} kcal · {total([r])[1]} g protein
                      </p>
                      <small>
                        {r.tags.length
                          ? "Contains " + r.tags.join(", ")
                          : "Check ingredient labels"}
                      </small>
                      <div className="foodRow">
                        <button onClick={() => open(r)}>View recipe</button>
                        <button
                          className="chip"
                          aria-label={"Plan " + r.title}
                          disabled={pending || planned[r.slot] === r.key}
                          onClick={() => schedule(r.slot, r.key)}
                        >
                          {planned[r.slot] === r.key ? "Planned" : "+ Plan"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {!results.length && (
                  <p>No matching recipes. Check your search and filters.</p>
                )}
              </>
            ) : tab === "Food library" ? (
              current ? (
                <div className="ingredientGrid">
                  <div>
                    {filtered.map((f) => (
                      <button
                        key={f.id}
                        aria-pressed={current.id === f.id}
                        onClick={() => inspect(f.id)}
                      >
                        {f.name}
                      </button>
                    ))}
                  </div>
                  <div>
                    <h3>{current.name}</h3>
                    <p>{current.description}</p>
                    <label>
                      Serving in grams
                      <input
                        type="number"
                        min="1"
                        max="2000"
                        value={grams || ""}
                        onChange={(e) =>
                          weigh(Math.min(2000, Math.max(0, +e.target.value)))
                        }
                      />
                    </label>
                    {grams > 0 && (
                      <Facts numbers={values([{ food: current, grams }])} />
                    )}
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={
                        "https://fdc.nal.usda.gov/food-details/" +
                        current.fdc +
                        "/nutrients"
                      }
                    >
                      USDA FoodData Central · {current.fdc} ↗
                    </a>
                    <small>
                      Estimates from SR Legacy. A dash means data is
                      unavailable.
                    </small>
                  </div>
                </div>
              ) : (
                <p>No matching foods.</p>
              )
            ) : tab === "Learn" ? (
              <>
                <h3>Nutrition basics</h3>
                <p>
                  Combine varied vegetables or fruit, a protein source and
                  grains or other starchy foods. Choose portions that fit your
                  needs.
                </p>
                {info.map(([title, copy]) => (
                  <details key={title}>
                    <summary>{title}</summary>
                    <p>{copy}</p>
                  </details>
                ))}
                <a href="https://medlineplus.gov/nutrition.html">
                  Learn more at MedlinePlus ↗
                </a>
              </>
            ) : (
              <>
                <h3>Shopping list</h3>
                <p>
                  {dateLabel(dates[0])} – {dateLabel(dates[6])} · Ingredient
                  weights as served. Meals conflicting with filters are
                  excluded.
                </p>
                {shopping.size ? (
                  [...shopping].map(([id, n]) => (
                    <label
                      className="basketLine"
                      key={id + "-" + dates[0] + "-" + n}
                    >
                      <input type="checkbox" />
                      {food(id).name}
                      <b>{n} g</b>
                    </label>
                  ))
                ) : (
                  <p>Plan a recipe to start your list.</p>
                )}
              </>
            )}
          </section>
        </>
      ) : (
        <Locked name="Personalized meals & shopping lists" />
      )}
      <DiaryPanel
        key={date}
        day={date}
        choose={changeDay}
        dirty={dirty}
        mark={mark}
        saving={saving}
        wait={savingDiary}
        planned={can("meals") ? plannedTitles : {}}
        onGlasses={drink}
      />
      <dialog className="recipeModal" ref={dialog} onClose={() => view(null)}>
        {chosen && (
          <>
            <div className="foodRow">
              <small>
                {chosen.slot} · {chosen.minutes} min
              </small>
              <button
                aria-label="Close recipe"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </div>
            <h3>{chosen.title}</h3>
            <p>
              {chosen.tags.length
                ? "Contains " + chosen.tags.join(", ") + ". "
                : ""}
              Check labels for allergens and cross-contact.
            </p>
            <label>
              Portions to prepare
              <select value={servings} onChange={(e) => scale(+e.target.value)}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            {chosen.ingredients.map((i) => (
              <div key={i.id} className="basketLine">
                {food(i.id).name}
                <b>{i.grams * servings} g</b>
              </div>
            ))}
            <p>{chosen.steps}</p>
            <strong>Estimated per portion</strong>
            <Facts numbers={total([chosen])} />
            {permits(chosen) ? (
              <button
                className="btn"
                disabled={pending || planned[chosen.slot] === chosen.key}
                onClick={() => schedule(chosen.slot, chosen.key)}
              >
                Plan one portion · {dateLabel(date)}
              </button>
            ) : (
              <strong>Conflicts with your food filters</strong>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
