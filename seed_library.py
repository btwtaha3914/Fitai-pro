"""Prepare the immutable data snapshot for migration 004 from the reviewed frontend assets."""
import gzip
import json
from pathlib import Path
from app.library import Record

base = Path(__file__).parent
source = base.parent / "frontend"
rows = json.loads((source / "src/lib/catalog.json").read_text(encoding="utf8"))
streams = json.loads((source / "src/lib/streaming.json").read_text(encoding="utf8"))
guides = json.loads((source / "public/guides.json").read_text(encoding="utf8"))
extra = {
    3: ["Rest on your forearms with elbows under shoulders.", "Extend your legs and support your weight on your toes. Keep your trunk steady and breathe normally.", "Lower your knees to finish."],
    7: ["Stand upright with the dumbbells at your sides.", "Step back and bend both knees while keeping your front foot planted.", "Return to standing through the front foot. Repeat on the other side."],
    10: ["Face the high pulley and take one end of the rope in each hand.", "Keep your upper arms beside your ribs as you straighten your elbows.", "Return slowly without letting the weight stack slam."],
    491: ["Stand with light dumbbells, arms open at shoulder level.", "Sit back into a controlled squat as you bring the weights in front of you.", "Stand and open your arms to the sides again."],
    803: ["Lie on one side with legs together and the lower arm supporting you.", "Lift the legs and upper torso toward one another without pulling your neck.", "Lower slowly and repeat on the opposite side."]
}


def hints(name, category, gear):
    n = name.lower()
    if category == "Recovery" or "smr" in n or "foam roll" in n:
        return 1, 20, "seconds", 30, "Rolling quickly or pressing directly on joints.", "Use gentle pressure on soft tissue. Avoid bones and painful spots."
    if category == "Stretching" or "stretch" in n or "isometric" in n or "plank" in n or " hold" in n:
        return 1, 20, "seconds", 30, "Forcing range, bouncing or holding the breath.", "Use a comfortable range. Release gradually if tension becomes painful."
    if category == "Cardio" or "walking" in n and "lunge" not in n:
        return 2, 30, "seconds", 60, "Starting faster than you can sustain.", "Start at an easy pace with a clear space and stable footing."
    if category in ("Plyometrics", "Olympic weightlifting", "Strongman", "Powerlifting") or "jump" in n:
        return 2, 3, "reps", 120, "Rushing the setup or starting the next effort while off balance.", "Learn the technique with qualified supervision before adding speed or load."
    if "squat" in n or "lunge" in n:
        mistake = "Heels lifting or knees collapsing inward."
    elif "curl" in n and "leg" not in n:
        mistake = "Swinging the torso to move the weight."
    elif "press" in n or "push-up" in n:
        mistake = "Losing wrist alignment or bouncing through the bottom position."
    elif "deadlift" in n or "row" in n:
        mistake = "Jerking the load or losing trunk control."
    else:
        mistake = "Using momentum or cutting the return phase short."
    safety = {"Barbell":"Set the safety supports where appropriate and use a spotter for heavy presses.",
              "Dumbbells":"Choose weights you can position and lower under control.",
              "Machine":"Adjust the machine to your body and secure the selector pin.",
              "Bands":"Check the band and anchor for wear before applying tension.",
              "Cable":"Check the attachment and selector pin before loading the cable."}
    return 2, 8, "reps", 90, mistake, safety.get(gear, "Check your setup and use a comfortable range. Stop if you feel pain.")


def record(i, row):
    name, muscle, secondary, level, gear, category, description = row[:7]
    sets, reps, unit, rest, mistakes, safety = hints(name, category, gear)
    steps = extra.get(i) or [s.strip() for s in guides[str(i)] if s.strip()]
    video, title, channel = streams.get(str(i), ["", name, "GymPlan"])
    local = row[7] if len(row)>7 else ""
    if local:
        assert (source / "public/demos" / (local+".mp4")).is_file()
    note = {683:"Seated ankle eversion uses a towel instead of a strap.",866:"Related instructor video uses a different twist."}.get(i,"")
    data = Record(name=name, primary=muscle, secondary=secondary, category=category,
        difficulty=level, equipment=gear, details=dict(
        description=description or f"{name} targets {muscle.lower()}. Equipment: {gear.lower()}.",
        steps=steps, mistakes=mistakes, safety=safety, sets=sets, reps=reps, unit=unit, rest=rest,
        local=local, youtube=video, title=title, channel=channel, animation=i==866, note=note))
    return dict(id=i, archived=False, revision=1, **data.model_dump())


if __name__ == "__main__":
    data = [record(i,r) for i,r in enumerate(rows)]
    assert len(data)==1016
    (base/"migrations/library004.json.gz").write_bytes(gzip.compress(json.dumps(data).encode(),mtime=0))
    print(len(data), "validated records")
