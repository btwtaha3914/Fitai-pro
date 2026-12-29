"""Platform roles are independent of member subscription plans."""
LABELS = {
    "user": "Member", "admin": "Super Admin", "platform": "Platform Admin",
    "content": "Content Manager", "fitness": "Fitness Expert",
    "nutrition": "Nutrition Expert", "ai": "AI Manager",
    "support": "Support Agent", "finance": "Finance Manager", "moderator": "Moderator",
}
GRANTS = {
    "user": [],
    "admin": ["reviews","videos","plans","users","sessions","suspend","roles","exercises","workouts","nutrition","moderation","analytics","settings","audit","ai","finance"],
    "platform": ["plans","users","sessions","suspend","moderation","analytics","settings","audit"],
    "content": ["videos","exercises","workouts","nutrition"],
    "fitness": ["reviews","videos","exercises","workouts"],
    "nutrition": ["nutrition"],
    "ai": ["ai"],
    "support": ["users","sessions"],
    "finance": ["finance"],
    "moderator": ["moderation"],
}


def effective(user):
    from sqlalchemy.orm import object_session
    from .db import Editorial
    defaults = GRANTS.get(user.role, [])
    if user.role in ("admin","user") or not defaults:
        return defaults
    db=object_session(user)
    policy=db.get(Editorial, f"staff:{user.id}") if db else None
    if not policy or policy.kind!="staff" or policy.body.get("role")!=user.role:
        return defaults
    return [scope for scope in defaults if scope in policy.body["access"]]


def allows(user, permission):
    return permission in effective(user)
