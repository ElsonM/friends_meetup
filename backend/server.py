from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import asyncio
import logging
import uuid
import secrets as py_secrets
from datetime import datetime, timezone, timedelta, date
from typing import List, Optional, Dict, Any

import bcrypt
import jwt
import requests
import resend
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, UploadFile, File, Form
from fastapi.responses import Response as FResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# --------------------------------------------------------------------------
# Config / DB
# --------------------------------------------------------------------------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"
ACCESS_TTL_MIN = 60 * 24  # 1 day for friend app simplicity
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
APP_NAME = os.environ.get("APP_NAME", "Hangout")
if RESEND_API_KEY:
    resend.api_key = RESEND_API_KEY

# ---------- Object storage (Emergent) ----------
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
_storage_key: Optional[str] = None


def init_storage() -> Optional[str]:
    """Initialize once. Returns storage_key (or None if not configured)."""
    global _storage_key
    if _storage_key:
        return _storage_key
    if not EMERGENT_LLM_KEY:
        return None
    try:
        r = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_LLM_KEY}, timeout=30)
        r.raise_for_status()
        _storage_key = r.json().get("storage_key")
        return _storage_key
    except Exception as e:
        logging.getLogger(__name__).error(f"Storage init failed: {e}")
        return None


def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=500, detail="Storage not configured")
    r = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    r.raise_for_status()
    return r.json()


def get_object(path: str) -> tuple[bytes, str]:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=500, detail="Storage not configured")
    r = requests.get(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key},
        timeout=60,
    )
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="Hangout — Friends Meetup Manager")
api = APIRouter(prefix="/api")


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TTL_MIN),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def set_auth_cookie(response: Response, token: str):
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=ACCESS_TTL_MIN * 60,
        path="/",
    )


def clear_auth_cookie(response: Response):
    response.delete_cookie("access_token", path="/")


def new_id() -> str:
    return str(uuid.uuid4())


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sanitize_user(u: Dict[str, Any]) -> Dict[str, Any]:
    u = dict(u)
    u.pop("_id", None)
    u.pop("password_hash", None)
    return u


async def get_current_user(request: Request) -> Dict[str, Any]:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


async def send_email_bg(to_email: str, subject: str, html: str):
    """Send email via Resend. Silent no-op if no API key configured."""
    if not RESEND_API_KEY:
        logger.info(f"[EMAIL-MOCK] to={to_email} subject={subject}")
        return
    try:
        params = {"from": SENDER_EMAIL, "to": [to_email], "subject": subject, "html": html}
        await asyncio.to_thread(resend.Emails.send, params)
    except Exception as e:
        logger.error(f"Email send failed: {e}")


# --------------------------------------------------------------------------
# Models
# --------------------------------------------------------------------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1, max_length=80)
    birthday: Optional[str] = None  # YYYY-MM-DD


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: Optional[str] = ""
    emoji: Optional[str] = None


class JoinGroupIn(BaseModel):
    invite_code: str


class MeetupCreate(BaseModel):
    group_id: str
    title: str = Field(min_length=1, max_length=120)
    place: str = Field(min_length=1, max_length=200)
    description: Optional[str] = ""
    # Either scheduled_at (ISO datetime) OR date_options (list of ISO datetimes) for poll
    scheduled_at: Optional[str] = None
    date_options: Optional[List[str]] = None


class VoteAvailabilityIn(BaseModel):
    status: str  # "yes" | "no" | "maybe"


class VoteDateOptionIn(BaseModel):
    option_ids: List[str]  # user's selected options (can be empty to clear)


class MeetupPatch(BaseModel):
    title: Optional[str] = None
    place: Optional[str] = None
    description: Optional[str] = None
    scheduled_at: Optional[str] = None


class FinalizeIn(BaseModel):
    option_id: str


class CommentIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


class BringItemIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class EventCreate(BaseModel):
    group_id: str
    title: str = Field(min_length=1, max_length=120)
    event_date: str  # YYYY-MM-DD
    kind: str = "event"  # "birthday" | "event"
    description: Optional[str] = ""
    recurring_yearly: bool = False
    person_name: Optional[str] = None


# --------------------------------------------------------------------------
# Startup / indexes / seed
# --------------------------------------------------------------------------
@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.groups.create_index("id", unique=True)
    await db.groups.create_index("invite_code", unique=True)
    await db.meetups.create_index("id", unique=True)
    await db.meetups.create_index("group_id")
    await db.events.create_index("id", unique=True)
    await db.events.create_index("group_id")
    await db.availability.create_index([("meetup_id", 1), ("user_id", 1)], unique=True)
    await db.date_votes.create_index([("meetup_id", 1), ("user_id", 1)], unique=True)
    await db.comments.create_index("meetup_id")
    await db.bring_items.create_index("meetup_id")
    await db.photos.create_index("meetup_id")
    await db.photos.create_index("id", unique=True)
    init_storage()
    await seed_admin()


async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@meetup.app").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    admin_name = os.environ.get("ADMIN_NAME", "Admin")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        uid = new_id()
        await db.users.insert_one(
            {
                "id": uid,
                "email": admin_email,
                "password_hash": hash_password(admin_password),
                "name": admin_name,
                "birthday": "1995-04-15",
                "role": "admin",
                "created_at": iso_now(),
            }
        )
        # Seed a default group with invite code
        gid = new_id()
        await db.groups.insert_one(
            {
                "id": gid,
                "name": "The Crew",
                "description": "Our default friend group — hangouts, birthdays, plans.",
                "emoji": "🎉",
                "invite_code": py_secrets.token_hex(4).upper(),
                "owner_id": uid,
                "member_ids": [uid],
                "created_at": iso_now(),
            }
        )
    elif not verify_password(admin_password, existing.get("password_hash", "")):
        await db.users.update_one(
            {"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}}
        )


@app.on_event("shutdown")
async def shutdown():
    client.close()


# --------------------------------------------------------------------------
# Auth routes
# --------------------------------------------------------------------------
@api.get("/")
async def root():
    return {"message": "Hangout API", "status": "ok"}


@api.post("/auth/register")
async def register(body: RegisterIn, response: Response):
    email = body.email.lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    uid = new_id()
    doc = {
        "id": uid,
        "email": email,
        "password_hash": hash_password(body.password),
        "name": body.name,
        "birthday": body.birthday,
        "role": "user",
        "created_at": iso_now(),
    }
    await db.users.insert_one(doc)
    token = create_access_token(uid, email)
    set_auth_cookie(response, token)
    return {"user": sanitize_user(doc), "token": token}


@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], email)
    set_auth_cookie(response, token)
    return {"user": sanitize_user(user), "token": token}


@api.post("/auth/logout")
async def logout(response: Response, user=Depends(get_current_user)):
    clear_auth_cookie(response)
    return {"ok": True}


@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user


# --------------------------------------------------------------------------
# Groups
# --------------------------------------------------------------------------
@api.post("/groups")
async def create_group(body: GroupCreate, user=Depends(get_current_user)):
    gid = new_id()
    doc = {
        "id": gid,
        "name": body.name,
        "description": body.description or "",
        "emoji": body.emoji or "🎉",
        "invite_code": py_secrets.token_hex(4).upper(),
        "owner_id": user["id"],
        "member_ids": [user["id"]],
        "created_at": iso_now(),
    }
    await db.groups.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/groups")
async def list_my_groups(user=Depends(get_current_user)):
    cursor = db.groups.find({"member_ids": user["id"]}, {"_id": 0})
    return await cursor.to_list(200)


@api.get("/groups/{group_id}")
async def get_group(group_id: str, user=Depends(get_current_user)):
    grp = await db.groups.find_one({"id": group_id}, {"_id": 0})
    if not grp or user["id"] not in grp.get("member_ids", []):
        raise HTTPException(status_code=404, detail="Group not found")
    members = await db.users.find(
        {"id": {"$in": grp["member_ids"]}}, {"_id": 0, "password_hash": 0}
    ).to_list(200)
    grp["members"] = members
    return grp


@api.post("/groups/join")
async def join_group(body: JoinGroupIn, user=Depends(get_current_user)):
    code = body.invite_code.strip().upper()
    grp = await db.groups.find_one({"invite_code": code})
    if not grp:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    if user["id"] in grp.get("member_ids", []):
        grp.pop("_id", None)
        return grp
    await db.groups.update_one({"id": grp["id"]}, {"$addToSet": {"member_ids": user["id"]}})
    grp = await db.groups.find_one({"id": grp["id"]}, {"_id": 0})
    return grp


@api.delete("/groups/{group_id}/members/{user_id}")
async def leave_group(group_id: str, user_id: str, user=Depends(get_current_user)):
    if user_id != user["id"]:
        raise HTTPException(status_code=403, detail="Cannot remove others")
    await db.groups.update_one({"id": group_id}, {"$pull": {"member_ids": user_id}})
    return {"ok": True}


# --------------------------------------------------------------------------
# Meetups
# --------------------------------------------------------------------------
async def _ensure_member(group_id: str, user_id: str):
    grp = await db.groups.find_one({"id": group_id, "member_ids": user_id}, {"_id": 0})
    if not grp:
        raise HTTPException(status_code=403, detail="Not a member of this group")
    return grp


@api.post("/meetups")
async def create_meetup(body: MeetupCreate, user=Depends(get_current_user)):
    grp = await _ensure_member(body.group_id, user["id"])
    if not body.scheduled_at and not body.date_options:
        raise HTTPException(status_code=400, detail="Provide scheduled_at or date_options")
    mid = new_id()
    options = []
    if body.date_options:
        for opt in body.date_options:
            options.append({"id": new_id(), "datetime": opt})
    doc = {
        "id": mid,
        "group_id": body.group_id,
        "title": body.title,
        "place": body.place,
        "description": body.description or "",
        "scheduled_at": body.scheduled_at,
        "date_options": options,
        "created_by": user["id"],
        "created_at": iso_now(),
    }
    await db.meetups.insert_one(doc)
    doc.pop("_id", None)
    # email members
    member_emails = await db.users.find(
        {"id": {"$in": grp["member_ids"]}}, {"_id": 0, "email": 1, "name": 1}
    ).to_list(200)
    subject = f"New meetup in {grp['name']}: {body.title}"
    html = f"""
    <div style='font-family:Nunito,sans-serif'>
      <h2>{grp.get('emoji','🎉')} New meetup!</h2>
      <p><b>{body.title}</b> at <b>{body.place}</b></p>
      <p>{body.description or ''}</p>
      <p>Open {APP_NAME} to cast your vote.</p>
    </div>
    """
    for m in member_emails:
        if m.get("email") and m["email"] != user["email"]:
            asyncio.create_task(send_email_bg(m["email"], subject, html))
    return doc


@api.get("/meetups")
async def list_meetups(group_id: Optional[str] = None, user=Depends(get_current_user)):
    my_groups = await db.groups.find({"member_ids": user["id"]}, {"_id": 0, "id": 1}).to_list(200)
    my_group_ids = [g["id"] for g in my_groups]
    q: Dict[str, Any] = {"group_id": {"$in": my_group_ids}}
    if group_id:
        if group_id not in my_group_ids:
            raise HTTPException(status_code=403, detail="Not a member")
        q = {"group_id": group_id}
    meetups = await db.meetups.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    return meetups


@api.get("/meetups/past-with-photos")
async def past_meetups_with_photos(user=Depends(get_current_user)):
    my_groups = await db.groups.find({"member_ids": user["id"]}, {"_id": 0, "id": 1}).to_list(200)
    group_ids = [g["id"] for g in my_groups]
    meetups = await db.meetups.find(
        {"group_id": {"$in": group_ids}}, {"_id": 0}
    ).sort("created_at", -1).to_list(500)
    out = []
    for m in meetups:
        photos = await _list_photos_for_meetup(m["id"])
        if photos:
            m["photos"] = photos
            m["photo_count"] = len(photos)
            out.append(m)
    return out


async def _list_photos_for_meetup(meetup_id: str) -> List[Dict[str, Any]]:
    photos = await db.photos.find(
        {"meetup_id": meetup_id, "is_deleted": {"$ne": True}}, {"_id": 0}
    ).sort("created_at", 1).to_list(1000)
    return photos


@api.get("/meetups/{meetup_id}")
async def get_meetup(meetup_id: str, user=Depends(get_current_user)):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    await _ensure_member(m["group_id"], user["id"])
    # Attach votes
    avails = await db.availability.find({"meetup_id": meetup_id}, {"_id": 0}).to_list(500)
    date_votes = await db.date_votes.find({"meetup_id": meetup_id}, {"_id": 0}).to_list(500)
    comments = await db.comments.find({"meetup_id": meetup_id}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    bring_items = await db.bring_items.find({"meetup_id": meetup_id}, {"_id": 0}).sort("created_at", 1).to_list(500)
    grp = await db.groups.find_one({"id": m["group_id"]}, {"_id": 0})
    members = await db.users.find(
        {"id": {"$in": grp["member_ids"]}}, {"_id": 0, "password_hash": 0}
    ).to_list(200)
    m.setdefault("poll_closed", False)
    m["availability"] = avails
    m["date_votes"] = date_votes
    m["comments"] = comments
    m["bring_items"] = bring_items
    m["photos"] = await _list_photos_for_meetup(meetup_id)
    m["members"] = members
    m["group"] = {"id": grp["id"], "name": grp["name"], "emoji": grp.get("emoji")}
    return m


@api.patch("/meetups/{meetup_id}")
async def update_meetup(meetup_id: str, body: MeetupPatch, user=Depends(get_current_user)):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    if m["created_by"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the creator can edit")
    updates = {k: v for k, v in body.model_dump(exclude_none=True).items()}
    if not updates:
        return m
    await db.meetups.update_one({"id": meetup_id}, {"$set": updates})
    updated = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    return updated


@api.post("/meetups/{meetup_id}/finalize")
async def finalize_meetup(meetup_id: str, body: FinalizeIn, user=Depends(get_current_user)):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    if m["created_by"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the creator can finalize")
    options = m.get("date_options") or []
    chosen = next((o for o in options if o["id"] == body.option_id), None)
    if not chosen:
        raise HTTPException(status_code=400, detail="Invalid option id")
    await db.meetups.update_one(
        {"id": meetup_id},
        {"$set": {"scheduled_at": chosen["datetime"], "poll_closed": True, "winning_option_id": body.option_id}},
    )
    # email members
    grp = await db.groups.find_one({"id": m["group_id"]}, {"_id": 0})
    member_emails = await db.users.find(
        {"id": {"$in": grp["member_ids"]}}, {"_id": 0, "email": 1, "name": 1}
    ).to_list(200)
    when = datetime.fromisoformat(chosen["datetime"].replace("Z", "+00:00")).strftime("%a %b %d, %H:%M UTC")
    subject = f"Locked in: {m['title']} — {when}"
    html = f"""
    <div style='font-family:Nunito,sans-serif'>
      <h2>🎉 It's official!</h2>
      <p><b>{m['title']}</b> at <b>{m['place']}</b></p>
      <p><b>When:</b> {when}</p>
      <p>See you there!</p>
    </div>
    """
    for em in member_emails:
        if em.get("email") and em["email"] != user["email"]:
            asyncio.create_task(send_email_bg(em["email"], subject, html))
    updated = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    return updated


# Comments
@api.post("/meetups/{meetup_id}/comments")
async def add_comment(meetup_id: str, body: CommentIn, user=Depends(get_current_user)):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    await _ensure_member(m["group_id"], user["id"])
    doc = {
        "id": new_id(),
        "meetup_id": meetup_id,
        "user_id": user["id"],
        "user_name": user.get("name"),
        "text": body.text.strip(),
        "created_at": iso_now(),
    }
    await db.comments.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.delete("/meetups/{meetup_id}/comments/{comment_id}")
async def delete_comment(meetup_id: str, comment_id: str, user=Depends(get_current_user)):
    c = await db.comments.find_one({"id": comment_id, "meetup_id": meetup_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Comment not found")
    if c["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the author can delete")
    await db.comments.delete_one({"id": comment_id})
    return {"ok": True}


# Bring items
@api.post("/meetups/{meetup_id}/bring-items")
async def add_bring_item(meetup_id: str, body: BringItemIn, user=Depends(get_current_user)):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    await _ensure_member(m["group_id"], user["id"])
    doc = {
        "id": new_id(),
        "meetup_id": meetup_id,
        "name": body.name.strip(),
        "claimed_by": None,
        "created_by": user["id"],
        "created_at": iso_now(),
    }
    await db.bring_items.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.post("/meetups/{meetup_id}/bring-items/{item_id}/claim")
async def claim_bring_item(meetup_id: str, item_id: str, user=Depends(get_current_user)):
    item = await db.bring_items.find_one({"id": item_id, "meetup_id": meetup_id}, {"_id": 0})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    await _ensure_member(m["group_id"], user["id"])
    # Toggle: if I claimed it, release; if unclaimed or someone else claimed, take it
    new_claimed = None if item.get("claimed_by") == user["id"] else user["id"]
    await db.bring_items.update_one({"id": item_id}, {"$set": {"claimed_by": new_claimed}})
    return {"ok": True, "claimed_by": new_claimed}


@api.delete("/meetups/{meetup_id}/bring-items/{item_id}")
async def delete_bring_item(meetup_id: str, item_id: str, user=Depends(get_current_user)):
    item = await db.bring_items.find_one({"id": item_id, "meetup_id": meetup_id}, {"_id": 0})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    if item["created_by"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the creator can delete")
    await db.bring_items.delete_one({"id": item_id})
    return {"ok": True}


# Photos
@api.post("/meetups/{meetup_id}/photos")
async def upload_photo(
    meetup_id: str,
    file: UploadFile = File(...),
    caption: Optional[str] = Form(None),
    user=Depends(get_current_user),
):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    await _ensure_member(m["group_id"], user["id"])
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported image type")
    data = await file.read()
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Image too large (max 10MB)")
    ext = (file.filename or "").rsplit(".", 1)[-1].lower() if file.filename and "." in file.filename else "bin"
    if len(ext) > 6:
        ext = "bin"
    photo_id = new_id()
    path = f"hangout/meetups/{meetup_id}/{photo_id}.{ext}"
    try:
        result = await asyncio.to_thread(put_object, path, data, content_type)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Storage upload failed: {e}")
        raise HTTPException(status_code=500, detail="Upload failed")
    doc = {
        "id": photo_id,
        "meetup_id": meetup_id,
        "storage_path": result.get("path", path),
        "original_filename": file.filename or f"{photo_id}.{ext}",
        "content_type": content_type,
        "size": result.get("size", len(data)),
        "uploaded_by": user["id"],
        "uploader_name": user.get("name"),
        "caption": (caption or "").strip() or None,
        "is_deleted": False,
        "created_at": iso_now(),
    }
    await db.photos.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/photos/{photo_id}/download")
async def download_photo(photo_id: str, user=Depends(get_current_user)):
    rec = await db.photos.find_one({"id": photo_id, "is_deleted": {"$ne": True}}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="Photo not found")
    # ensure user is in the group this meetup belongs to
    m = await db.meetups.find_one({"id": rec["meetup_id"]}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    await _ensure_member(m["group_id"], user["id"])
    try:
        data, ct = await asyncio.to_thread(get_object, rec["storage_path"])
    except Exception as e:
        logger.error(f"Storage fetch failed: {e}")
        raise HTTPException(status_code=500, detail="Fetch failed")
    return FResponse(
        content=data,
        media_type=rec.get("content_type") or ct or "application/octet-stream",
        headers={"Cache-Control": "private, max-age=3600"},
    )


@api.delete("/meetups/{meetup_id}/photos/{photo_id}")
async def delete_photo(meetup_id: str, photo_id: str, user=Depends(get_current_user)):
    rec = await db.photos.find_one({"id": photo_id, "meetup_id": meetup_id}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="Photo not found")
    if rec["uploaded_by"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the uploader can delete")
    await db.photos.update_one({"id": photo_id}, {"$set": {"is_deleted": True}})
    return {"ok": True}


# ICS export
def _ics_escape(s: str) -> str:
    return (s or "").replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")


def _ics_dt(iso_str: str) -> str:
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        return dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    except Exception:
        return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


@api.get("/meetups/{meetup_id}/ics")
async def meetup_ics(meetup_id: str, user=Depends(get_current_user)):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    await _ensure_member(m["group_id"], user["id"])
    if not m.get("scheduled_at"):
        raise HTTPException(status_code=400, detail="Meetup has no scheduled date yet")
    start_dt = datetime.fromisoformat(m["scheduled_at"].replace("Z", "+00:00")).astimezone(timezone.utc)
    end_dt = start_dt + timedelta(hours=2)
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        f"PRODID:-//{APP_NAME}//Meetup//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        f"UID:{m['id']}@hangout",
        f"DTSTAMP:{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}",
        f"DTSTART:{start_dt.strftime('%Y%m%dT%H%M%SZ')}",
        f"DTEND:{end_dt.strftime('%Y%m%dT%H%M%SZ')}",
        f"SUMMARY:{_ics_escape(m['title'])}",
        f"LOCATION:{_ics_escape(m['place'])}",
        f"DESCRIPTION:{_ics_escape(m.get('description') or '')}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    body = "\r\n".join(lines) + "\r\n"
    from fastapi.responses import Response as FResponse
    fname = (m["title"].replace(" ", "_") or "meetup") + ".ics"
    return FResponse(
        content=body,
        media_type="text/calendar",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@api.post("/meetups/{meetup_id}/availability")
async def set_availability(meetup_id: str, body: VoteAvailabilityIn, user=Depends(get_current_user)):
    if body.status not in ("yes", "no", "maybe"):
        raise HTTPException(status_code=400, detail="Invalid status")
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    await _ensure_member(m["group_id"], user["id"])
    await db.availability.update_one(
        {"meetup_id": meetup_id, "user_id": user["id"]},
        {
            "$set": {
                "meetup_id": meetup_id,
                "user_id": user["id"],
                "status": body.status,
                "updated_at": iso_now(),
            }
        },
        upsert=True,
    )
    return {"ok": True, "status": body.status}


@api.post("/meetups/{meetup_id}/date-votes")
async def set_date_votes(meetup_id: str, body: VoteDateOptionIn, user=Depends(get_current_user)):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    await _ensure_member(m["group_id"], user["id"])
    valid_ids = {o["id"] for o in m.get("date_options", [])}
    for oid in body.option_ids:
        if oid not in valid_ids:
            raise HTTPException(status_code=400, detail="Invalid option id")
    await db.date_votes.update_one(
        {"meetup_id": meetup_id, "user_id": user["id"]},
        {
            "$set": {
                "meetup_id": meetup_id,
                "user_id": user["id"],
                "option_ids": body.option_ids,
                "updated_at": iso_now(),
            }
        },
        upsert=True,
    )
    return {"ok": True, "option_ids": body.option_ids}


@api.delete("/meetups/{meetup_id}")
async def delete_meetup(meetup_id: str, user=Depends(get_current_user)):
    m = await db.meetups.find_one({"id": meetup_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Meetup not found")
    if m["created_by"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the creator can delete")
    await db.meetups.delete_one({"id": meetup_id})
    await db.availability.delete_many({"meetup_id": meetup_id})
    await db.date_votes.delete_many({"meetup_id": meetup_id})
    await db.comments.delete_many({"meetup_id": meetup_id})
    await db.bring_items.delete_many({"meetup_id": meetup_id})
    await db.photos.update_many({"meetup_id": meetup_id}, {"$set": {"is_deleted": True}})
    return {"ok": True}


# --------------------------------------------------------------------------
# Events / Birthdays
# --------------------------------------------------------------------------
@api.post("/events")
async def create_event(body: EventCreate, user=Depends(get_current_user)):
    await _ensure_member(body.group_id, user["id"])
    if body.kind not in ("birthday", "event"):
        raise HTTPException(status_code=400, detail="Invalid kind")
    eid = new_id()
    doc = {
        "id": eid,
        "group_id": body.group_id,
        "title": body.title,
        "event_date": body.event_date,
        "kind": body.kind,
        "description": body.description or "",
        "recurring_yearly": body.recurring_yearly or (body.kind == "birthday"),
        "person_name": body.person_name,
        "created_by": user["id"],
        "created_at": iso_now(),
    }
    await db.events.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/events")
async def list_events(group_id: Optional[str] = None, user=Depends(get_current_user)):
    my_groups = await db.groups.find({"member_ids": user["id"]}, {"_id": 0, "id": 1}).to_list(200)
    my_group_ids = [g["id"] for g in my_groups]
    q: Dict[str, Any] = {"group_id": {"$in": my_group_ids}}
    if group_id:
        if group_id not in my_group_ids:
            raise HTTPException(status_code=403, detail="Not a member")
        q = {"group_id": group_id}
    events = await db.events.find(q, {"_id": 0}).to_list(1000)
    return events


@api.delete("/events/{event_id}")
async def delete_event(event_id: str, user=Depends(get_current_user)):
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    if ev["created_by"] != user["id"]:
        raise HTTPException(status_code=403, detail="Only the creator can delete")
    await db.events.delete_one({"id": event_id})
    return {"ok": True}


def _next_occurrence(date_str: str, recurring: bool) -> Optional[date]:
    try:
        d = datetime.strptime(date_str, "%Y-%m-%d").date()
    except Exception:
        return None
    today = datetime.now(timezone.utc).date()
    if recurring:
        candidate = d.replace(year=today.year)
        if candidate < today:
            candidate = d.replace(year=today.year + 1)
        return candidate
    return d if d >= today else None


@api.get("/dashboard/summary")
async def dashboard_summary(user=Depends(get_current_user)):
    my_groups = await db.groups.find({"member_ids": user["id"]}, {"_id": 0}).to_list(200)
    group_ids = [g["id"] for g in my_groups]

    # Upcoming meetups (next 60 days)
    meetups = await db.meetups.find(
        {"group_id": {"$in": group_ids}}, {"_id": 0}
    ).to_list(500)
    now = datetime.now(timezone.utc)
    upcoming_meetups = []
    for m in meetups:
        when = m.get("scheduled_at")
        if when:
            try:
                dt = datetime.fromisoformat(when.replace("Z", "+00:00"))
                if dt >= now - timedelta(hours=12):
                    upcoming_meetups.append({**m, "_sort": dt.isoformat()})
            except Exception:
                pass
        else:
            # Poll-only meetup — always include, sort by creation
            upcoming_meetups.append({**m, "_sort": m.get("created_at", "")})
    upcoming_meetups.sort(key=lambda x: x["_sort"])
    for m in upcoming_meetups:
        m.pop("_sort", None)

    # Upcoming events/birthdays (next 90 days)
    events = await db.events.find({"group_id": {"$in": group_ids}}, {"_id": 0}).to_list(1000)
    enriched = []
    today = now.date()
    horizon = today + timedelta(days=90)
    for e in events:
        nxt = _next_occurrence(e["event_date"], e.get("recurring_yearly", False))
        if nxt and today <= nxt <= horizon:
            enriched.append({**e, "next_date": nxt.isoformat(), "days_until": (nxt - today).days})
    enriched.sort(key=lambda x: x["next_date"])

    return {
        "groups": my_groups,
        "upcoming_meetups": upcoming_meetups[:10],
        "upcoming_events": enriched[:10],
        "user": user,
    }


# --------------------------------------------------------------------------
# Wire app
# --------------------------------------------------------------------------
app.include_router(api)

_cors = os.environ.get("CORS_ORIGINS", "*")
_origins = [o.strip() for o in _cors.split(",")] if _cors != "*" else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
