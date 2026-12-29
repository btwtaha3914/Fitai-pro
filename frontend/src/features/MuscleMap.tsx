"use client";
// Left-side contours in each illustration's 768 × 980 coordinate space.
// Mirror around the individual figure's midline, not the image center.
type Shape = [string, boolean, string, string?];
const contours: Shape[] = [
  [
    "Hands",
    false,
    "M15 452 L44 457 L49 506 L36 551 L9 539 L2 491Z",
    "M34 461 L58 469 L53 548 L22 549 L14 493Z",
  ],
  [
    "Feet",
    false,
    "M97 880 L127 880 L132 942 L119 961 L71 951Z",
    "M106 882 L127 882 L133 952 L83 955Z",
  ],
  [
    "Hip flexors",
    false,
    "M119 379 L154 400 L175 424 L190 430 L189 494 L145 443 L112 403Z",
    "M126 392 L174 434 L192 439 L190 492 L114 417Z",
  ],
  [
    "Chest",
    false,
    "M191 202 Q191 168 151 168 Q121 186 99 223 Q120 272 178 245 Q194 239 191 202",
    "M194 216 Q189 183 148 184 L118 235 Q113 297 170 291 L194 288Z",
  ],
  [
    "Shoulders",
    false,
    "M67 257 Q37 162 139 163 Q91 220 67 257",
    "M87 265 Q64 191 145 180 Q125 224 87 265",
  ],
  [
    "Biceps",
    false,
    "M99 224 Q121 285 65 342 Q47 293 75 246Z",
    "M114 232 Q135 275 82 352 Q70 321 85 267Z",
  ],
  [
    "Forearms",
    false,
    "M51 302 Q21 333 23 382 L15 450 L44 456 Q58 416 77 385 L88 318 L64 344Z",
    "M74 318 Q43 353 44 397 L33 459 L57 466 Q70 427 94 391 L103 328 L82 354Z",
  ],
  [
    "Core",
    false,
    "M151 253 Q170 249 192 241 L192 424 L175 423 Q149 356 151 253",
    "M160 305 L194 300 L194 438 L176 436 Q154 371 160 305",
  ],
  [
    "Obliques",
    false,
    "M106 244 L150 255 Q148 350 172 421 L121 382 Q133 337 106 279Z",
    "M130 309 L158 305 Q158 383 172 433 L126 392 Q154 351 130 309",
  ],
  [
    "Quadriceps",
    false,
    "M116 404 Q79 521 94 593 L116 637 L132 620 L153 659 Q183 565 153 463Z",
    "M116 418 Q69 540 112 643 L133 616 L153 666 Q181 541 151 460Z",
  ],
  [
    "Adductors",
    false,
    "M143 413 L190 425 L190 504 L171 601 Q170 490 143 413",
    "M144 426 L194 437 L190 505 L174 601 Q166 494 144 426",
  ],
  [
    "Shins",
    false,
    "M105 659 Q115 683 89 718 Q68 749 100 878 L121 886 L117 725 L133 690Z",
    "M110 670 Q107 696 91 727 Q77 764 106 882 L127 882 L120 717 L137 690Z",
  ],
  [
    "Neck",
    true,
    "M550 83 L582 79 L581 159 L549 127Z",
    "M551 107 L579 93 L579 184 L552 151Z",
  ],
  [
    "Traps",
    true,
    "M551 125 L506 153 L495 162 L535 178 Q554 193 581 277 L581 156Z",
    "M552 152 L500 186 L532 201 Q561 234 578 280 L578 180Z",
  ],
  [
    "Shoulders",
    true,
    "M450 236 Q435 174 494 161 L528 173 Q499 205 450 236",
    "M468 261 Q458 193 500 185 L528 202 Q483 237 468 261",
  ],
  [
    "Triceps",
    true,
    "M482 215 Q512 261 465 331 L444 320 Q433 242 482 215",
    "M495 233 Q521 272 480 352 L461 341 Q452 269 495 233",
  ],
  [
    "Forearms",
    true,
    "M441 297 Q413 335 417 389 L413 452 L440 459 Q446 419 469 380 L479 312 L464 337Z",
    "M459 317 Q433 342 431 396 L417 461 L442 467 Q455 421 476 385 L487 329 L479 353Z",
  ],
  [
    "Back",
    true,
    "M484 215 L530 176 Q551 216 550 240 Q516 257 498 240Z",
    "M497 233 L529 204 Q558 229 555 258 Q520 279 505 267Z",
  ],
  [
    "Lats",
    true,
    "M495 237 Q535 257 551 239 L577 283 L548 358 Q493 301 495 237",
    "M506 269 Q533 287 556 255 L576 296 L548 365 Q517 335 506 269",
  ],
  [
    "Lower back",
    true,
    "M513 315 Q541 362 580 281 L581 419 Q550 360 507 377Z",
    "M524 327 Q547 379 577 296 L578 410 Q537 382 512 395Z",
  ],
  [
    "Glutes",
    true,
    "M581 422 Q550 359 510 412 Q488 468 512 519 Q534 494 580 488Z",
    "M578 410 Q539 387 506 407 Q481 441 484 500 L571 504Z",
  ],
  [
    "Abductors",
    true,
    "M510 384 Q469 488 482 566 L504 570 L511 519 Q487 461 510 384",
    "M509 400 Q469 485 481 559 L503 561 L502 502 Q486 464 509 400",
  ],
  [
    "Hamstrings",
    true,
    "M514 517 Q542 495 578 490 L562 601 L540 689 L517 655 L496 688 L483 570 L505 572Z",
    "M502 502 L574 506 L559 608 L539 699 L517 668 L496 694 L481 563 L504 563Z",
  ],
  [
    "Calves",
    true,
    "M493 691 Q469 723 474 771 L491 852 L508 802 Q565 805 539 693 L518 658Z",
    "M496 697 Q466 731 477 786 L497 855 L512 807 Q562 797 539 699 L517 671Z",
  ],
];
export function MuscleMap({
  model,
  name,
  choose,
}: {
  model: number;
  name: string;
  choose: (name: string) => void;
}) {
  return (
    <div className="figure" key={model}>
      <img
        alt="Front and back muscle illustration"
        src={"/map" + model + ".webp"}
      />
      <svg
        viewBox="0 0 768 980"
        aria-label="Choose a muscle"
        className="bodyMap"
      >
        {contours.map(([label, rear, male, female], i) => {
          const center = rear ? (model ? 579 : 582) : model ? 194 : 193;
          const d = model && female ? female : male;
          return (
            <g
              key={i}
              className={label === name ? "lit" : ""}
              onClick={() => choose(label)}
            >
              <title>{label}</title>
              <path
                d={d}
                role="button"
                aria-label={
                  "Select " +
                  label +
                  ((label === "Shoulders" && rear) ||
                  (label === "Forearms" && rear)
                    ? " rear"
                    : "")
                }
                aria-pressed={label === name}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    choose(label);
                  }
                }}
              />
              <path
                aria-hidden="true"
                d={d}
                transform={"translate(" + center * 2 + " 0) scale(-1 1)"}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
