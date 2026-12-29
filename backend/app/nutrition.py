"""Member meal planning. Ingredient weights refer to the listed preparation state."""
import json
from datetime import date
from pathlib import Path
from typing import Literal
from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field, ConfigDict, model_validator
from sqlalchemy import select

from .db import Editorial, MealBoard, User

FOODS = {x["id"]: x for x in json.loads(Path(__file__).with_name("foods.json").read_text("utf8"))}
ALLERGENS = ["Milk", "Egg", "Fish", "Shellfish", "Tree nuts", "Peanuts", "Wheat", "Soy", "Sesame"]
RECIPES = {}


def recipe(key, slot, title, minutes, steps, *items):
    ingredients = [{"id": n, "grams": g} for n, g in items]
    tags = sorted({FOODS[n]["allergen"] for n,g in items} - {""})
    RECIPES[key] = dict(key=key, slot=slot, title=title, minutes=minutes,
                        steps=steps, ingredients=ingredients, tags=tags)


recipe("oats","breakfast","Berry & chia oats",8,"Simmer the oats in water until soft. Stir in chia and sliced banana. Finish with blueberries.",(8120,50),(12006,10),(9040,80),(9050,65))
recipe("toast","breakfast","Avocado egg toast",6,"Toast the bread. Mash avocado with lemon and spread over the toast. Top with sliced boiled egg and tomato.",(18075,65),(9037,60),(9152,8),(1129,100),(11529,60))
recipe("yogurt","breakfast","Strawberry crunch",5,"Slice strawberries into the yogurt. Top with chopped walnuts and a drizzle of honey.",(1256,180),(9316,100),(12155,20),(19296,8))
recipe("sunrise","breakfast","Apple quinoa breakfast bowl",6,"Warm the cooked quinoa with a splash of water. Fold in diced apple and raisins. Sprinkle with pumpkin seeds.",(20137,160),(9003,100),(9299,15),(12014,20))
recipe("scramble","breakfast","Tofu & pepper skillet",12,"Soften diced pepper in the oil. Crumble in tofu and cook until hot. Fold in spinach and serve with the baked potato.",(16159,120),(11821,80),(4053,5),(11457,50),(11357,120))
recipe("cocoa","breakfast","Banana cocoa porridge",9,"Simmer oats with milk until tender. Mix in cocoa and mashed banana, then swirl through peanut butter.",(8120,45),(1077,200),(19165,5),(9040,80),(16098,12))
recipe("lemon","lunch","Lemon chickpea bowl",10,"Dice cucumber and tomato. Toss with quinoa and chickpeas. Whisk oil with lemon juice and fold it through.",(16057,115),(20137,120),(11205,80),(11529,90),(4053,8),(9152,12))
recipe("pita","lunch","Chicken salad pita",10,"Chop the roast chicken and cucumber. Toss with yogurt and lemon. Layer spinach and the filling inside a warmed pita.",(5064,90),(18042,65),(11205,60),(1256,40),(9152,8),(11457,35))
recipe("beans","lunch","Black bean rice bowl",10,"Warm rice with beans and sweet corn. Spoon diced tomato and avocado on top. Finish with lemon.",(20037,130),(16015,120),(11168,65),(11529,90),(9037,50),(9152,10))
recipe("tuna","lunch","Tuna & potato salad",8,"Cube the baked potato. Toss with drained tuna, spinach, cucumber, oil and lemon juice.",(15121,85),(11357,180),(11457,45),(11205,60),(4053,7),(9152,12))
recipe("lentils","lunch","Warm lentil salad",12,"Soften sliced carrot and onion in oil. Warm through the lentils and quinoa. Stir in spinach and lemon to serve.",(16070,140),(20137,100),(11124,70),(11282,25),(11457,50),(4053,8),(9152,10))
recipe("pocket","lunch","Cheddar bean pocket",8,"Mash warm pinto beans with tomato. Fill pita with the beans, cheddar and sliced red pepper.",(18042,65),(16043,110),(11529,70),(1009,25),(11821,65))
recipe("sweet","dinner","Stuffed sweet potato",12,"Warm lentils with tomato sauce and spinach. Split the baked sweet potato and fill it with lentils. Finish with pumpkin seeds.",(11508,190),(16070,135),(11549,80),(11457,55),(12014,12))
recipe("salmon","dinner","Salmon & broccoli rice",12,"Steam broccoli until tender. Serve alongside cooked salmon and brown rice. Dress with olive oil and lemon.",(15209,115),(11090,140),(20037,140),(9152,10),(4053,5))
recipe("tofu","dinner","Sesame tofu rice",16,"Brown cubed tofu in oil. Stir in sliced zucchini and red pepper until tender. Serve on rice with sesame seeds.",(16159,150),(11477,90),(11821,80),(20037,150),(4053,7),(12023,7))
recipe("pasta","dinner","Tomato chicken pasta",22,"Boil pasta according to the package. Soften mushrooms in oil and add tomato sauce and roasted chicken. Heat through, then toss with drained pasta.",(20124,70),(11260,100),(11549,120),(5064,90),(4053,5))
recipe("shrimp","dinner","Lemon shrimp quinoa",12,"Sauté chopped zucchini and red pepper in olive oil. Add cooked shrimp and quinoa, warm through and finish with lemon.",(15151,110),(20137,150),(11477,100),(11821,80),(4053,8),(9152,10))
recipe("stew","dinner","Two-bean tomato stew",18,"Soften onion and carrot in oil. Stir in both cooked beans and tomato sauce. Simmer with a splash of water until thick and serve over rice.",(16033,90),(16015,80),(11282,30),(11124,60),(11549,120),(4053,5),(20037,110))
recipe("dip","snack","Carrot & chickpea dip",7,"Mash chickpeas with lemon, oil and a little water. Serve with carrot sticks.",(16057,70),(9152,8),(4053,4),(11124,80))
recipe("apple","snack","Apple almond wedges",3,"Slice the apple into wedges and spread with almond butter.",(9003,150),(12195,18))
recipe("fruit","snack","Citrus seed cup",5,"Combine orange segments with pineapple chunks and sprinkle with pumpkin seeds.",(9200,90),(9266,85),(12014,15))
recipe("smoothie","snack","Berry soy smoothie",5,"Blend soy milk with banana and strawberries until smooth.",(16139,180),(9040,65),(9316,80))
recipe("grapes","snack","Grapes & cheddar",3,"Halve washed grapes and pair with small cubes of cheddar.",(9132,90),(1009,25))
recipe("peanut","snack","Peanut banana bites",4,"Slice banana into rounds. Top with peanut butter and sprinkle with chia.",(9040,100),(16098,15),(12006,5))


def catalog(db):
    result={key:dict(**recipe,revision=0,published=True) for key,recipe in RECIPES.items()}
    for row in db.scalars(select(Editorial).where(Editorial.kind=="recipe").order_by(Editorial.key)):
        result[row.key]=dict(**row.body,key=row.key,revision=row.revision,published=row.published)
    return result


class Board(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: int = Field(default=0, ge=0)
    diet: Literal["Any","Vegetarian","Vegan","Pescatarian"] = "Any"
    allergies: list[str] = Field(default_factory=list,max_length=9)
    avoid: list[int] = Field(default_factory=list,max_length=59)
    favorites: list[str] = Field(default_factory=list,max_length=1000)
    calendar: dict[date,dict[Literal["breakfast","lunch","dinner","snack"],str]] = Field(default_factory=dict,max_length=730)

    def permits(self, recipe):
        excluded = set(self.avoid)
        if self.diet != "Any":
            excluded.add(5064)
        if self.diet in ("Vegetarian","Vegan"):
            excluded.update([15121,15209,15151])
        if self.diet == "Vegan":
            excluded.update([1129,1077,1256,1009,19296])
        return not set(self.allergies).intersection(recipe["tags"]) and not any(i["id"] in excluded for i in recipe["ingredients"])

    @model_validator(mode="after")
    def validate_ids(self):
        if set(self.allergies)-set(ALLERGENS) or set(self.avoid)-FOODS.keys():
            raise ValueError("Invalid preference")
        return self


def board_for(db, user):
    row = db.get(MealBoard,user.id)
    return Board(**row.board) if row else Board()


def routes(api, db_type, current):
    @api.get("/meal-board")
    def load(db:db_type, user:User=Depends(current)):
        board=board_for(db,user)
        saved={k for slots in board.calendar.values() for k in slots.values()}
        recipes=[r for r in catalog(db).values() if r["published"] or r["key"] in saved]
        return dict(board=board,foods=list(FOODS.values()),recipes=recipes,allergens=ALLERGENS)

    @api.put("/meal-board")
    def save(data:Board, db:db_type, user:User=Depends(current)):
        db.scalar(select(User).where(User.id==user.id).with_for_update())
        row = db.get(MealBoard,user.id)
        prior = Board(**row.board) if row else Board()
        if data.calendar!=prior.calendar:
            from .subscriptions import require_feature
            require_feature(db,user.id,"meals")
        if prior.revision!=data.revision:
            raise HTTPException(409,"Calendar changed. Reload before editing.")
        recipes=catalog(db)
        if any(k not in recipes or not recipes[k]["published"] for k in set(data.favorites)-set(prior.favorites)):
            raise HTTPException(422,"Unknown recipe.")
        for day,slots in data.calendar.items():
            for slot,key in slots.items():
                if key not in recipes or recipes[key]["slot"]!=slot:
                    raise HTTPException(422,"Unknown recipe slot.")
                if key!=prior.calendar.get(day,{}).get(slot) and (not recipes[key]["published"] or not data.permits(recipes[key])):
                    raise HTTPException(422,"Recipe conflicts with food filters.")
        data.revision+=1
        if not row:
            row=MealBoard(user_id=user.id)
            db.add(row)
        row.board=data.model_dump(mode="json")
        db.commit()
        return data
