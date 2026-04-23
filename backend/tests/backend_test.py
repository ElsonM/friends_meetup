"""Backend tests for Hangout — friends meetup manager"""
import os
import uuid
import pytest
import requests

BASE = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE:
    # Fallback read from frontend/.env
    try:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    BASE = line.split("=", 1)[1].strip().rstrip("/")
    except Exception:
        pass
API = f"{BASE}/api"

ADMIN_EMAIL = "admin@meetup.app"
ADMIN_PASSWORD = "admin123"


@pytest.fixture(scope="session")
def admin_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "token" in data and "user" in data
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    s.user = data["user"]
    s.token = data["token"]
    return s


@pytest.fixture(scope="session")
def user2_session():
    s = requests.Session()
    email = f"TEST_u2_{uuid.uuid4().hex[:8]}@example.com"
    r = s.post(f"{API}/auth/register", json={"email": email, "password": "pw12345", "name": "User Two", "birthday": "1990-06-10"})
    assert r.status_code == 200, r.text
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    s.user = data["user"]
    s.email = email
    return s


# ---- Auth ----
def test_root():
    r = requests.get(f"{API}/")
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


def test_register_and_cookie():
    email = f"TEST_reg_{uuid.uuid4().hex[:8]}@example.com"
    s = requests.Session()
    r = s.post(f"{API}/auth/register", json={"email": email, "password": "pw12345", "name": "Reg User"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["user"]["email"] == email.lower()
    assert "password_hash" not in data["user"]
    assert data["token"]
    assert "access_token" in s.cookies.get_dict()
    # me via cookie
    r2 = s.get(f"{API}/auth/me")
    assert r2.status_code == 200
    assert r2.json()["email"] == email.lower()


def test_register_duplicate():
    email = f"TEST_dup_{uuid.uuid4().hex[:8]}@example.com"
    requests.post(f"{API}/auth/register", json={"email": email, "password": "pw12345", "name": "D"})
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "pw12345", "name": "D"})
    assert r.status_code == 400


def test_login_admin_and_me_bearer(admin_session):
    r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {admin_session.token}"})
    assert r.status_code == 200
    assert r.json()["email"] == ADMIN_EMAIL


def test_login_invalid():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"})
    assert r.status_code == 401


def test_logout_clears_cookie():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200
    r2 = s.post(f"{API}/auth/logout")
    assert r2.status_code == 200
    # cookie removed/expired; subsequent me via session should fail
    r3 = s.get(f"{API}/auth/me")
    assert r3.status_code == 401


# ---- Groups ----
def test_group_crud_and_join(admin_session, user2_session):
    r = admin_session.post(f"{API}/groups", json={"name": "TEST_G", "description": "d", "emoji": "🎈"})
    assert r.status_code == 200, r.text
    g = r.json()
    assert g["invite_code"] and admin_session.user["id"] in g["member_ids"]
    gid = g["id"]

    # list groups
    r = admin_session.get(f"{API}/groups")
    assert r.status_code == 200
    assert any(x["id"] == gid for x in r.json())

    # non-member cannot get
    r = user2_session.get(f"{API}/groups/{gid}")
    assert r.status_code == 404

    # join with invite code
    r = user2_session.post(f"{API}/groups/join", json={"invite_code": g["invite_code"]})
    assert r.status_code == 200
    assert user2_session.user["id"] in r.json()["member_ids"]

    # now member can get with members array
    r = user2_session.get(f"{API}/groups/{gid}")
    assert r.status_code == 200
    data = r.json()
    assert "members" in data and len(data["members"]) >= 2

    # invalid invite
    r = user2_session.post(f"{API}/groups/join", json={"invite_code": "NOPE0000"})
    assert r.status_code == 404


# ---- Meetups ----
@pytest.fixture(scope="session")
def shared_group(admin_session, user2_session):
    r = admin_session.post(f"{API}/groups", json={"name": "TEST_Shared", "emoji": "🎉"})
    g = r.json()
    user2_session.post(f"{API}/groups/join", json={"invite_code": g["invite_code"]})
    return g


def test_meetup_single_date(admin_session, shared_group):
    r = admin_session.post(f"{API}/meetups", json={
        "group_id": shared_group["id"], "title": "TEST_Coffee", "place": "Cafe",
        "scheduled_at": "2026-05-01T18:00:00+00:00"
    })
    assert r.status_code == 200, r.text
    m = r.json()
    assert m["scheduled_at"] and m["date_options"] == []

    # availability
    r = admin_session.post(f"{API}/meetups/{m['id']}/availability", json={"status": "yes"})
    assert r.status_code == 200
    # invalid status
    r = admin_session.post(f"{API}/meetups/{m['id']}/availability", json={"status": "sure"})
    assert r.status_code == 400

    # GET detail
    r = admin_session.get(f"{API}/meetups/{m['id']}")
    assert r.status_code == 200
    d = r.json()
    assert any(a["status"] == "yes" for a in d["availability"])
    assert d["group"]["id"] == shared_group["id"]


def test_meetup_poll_and_votes(admin_session, user2_session, shared_group):
    r = admin_session.post(f"{API}/meetups", json={
        "group_id": shared_group["id"], "title": "TEST_Poll", "place": "Park",
        "date_options": ["2026-06-01T18:00:00+00:00", "2026-06-02T18:00:00+00:00"]
    })
    assert r.status_code == 200, r.text
    m = r.json()
    assert len(m["date_options"]) == 2
    opt_ids = [o["id"] for o in m["date_options"]]

    # valid vote
    r = user2_session.post(f"{API}/meetups/{m['id']}/date-votes", json={"option_ids": [opt_ids[0]]})
    assert r.status_code == 200
    # invalid option id
    r = user2_session.post(f"{API}/meetups/{m['id']}/date-votes", json={"option_ids": ["bad-id"]})
    assert r.status_code == 400

    # list meetups filtered
    r = admin_session.get(f"{API}/meetups", params={"group_id": shared_group["id"]})
    assert r.status_code == 200
    assert any(x["id"] == m["id"] for x in r.json())


def test_meetup_non_member_rejected(admin_session):
    # create a group only admin is in
    g = admin_session.post(f"{API}/groups", json={"name": "TEST_Private"}).json()
    s2 = requests.Session()
    email = f"TEST_out_{uuid.uuid4().hex[:6]}@ex.com"
    s2.post(f"{API}/auth/register", json={"email": email, "password": "pw12345", "name": "Out"})
    r = s2.post(f"{API}/meetups", json={"group_id": g["id"], "title": "X", "place": "Y", "scheduled_at": "2026-07-01T18:00:00+00:00"})
    assert r.status_code == 403


def test_meetup_delete_only_creator(admin_session, user2_session, shared_group):
    m = admin_session.post(f"{API}/meetups", json={
        "group_id": shared_group["id"], "title": "TEST_Del", "place": "X",
        "scheduled_at": "2026-08-01T18:00:00+00:00"
    }).json()
    r = user2_session.delete(f"{API}/meetups/{m['id']}")
    assert r.status_code == 403
    r = admin_session.delete(f"{API}/meetups/{m['id']}")
    assert r.status_code == 200
    r = admin_session.get(f"{API}/meetups/{m['id']}")
    assert r.status_code == 404


def test_meetup_requires_date_or_options(admin_session, shared_group):
    r = admin_session.post(f"{API}/meetups", json={"group_id": shared_group["id"], "title": "T", "place": "P"})
    assert r.status_code == 400


# ---- Events ----
def test_events_crud(admin_session, user2_session, shared_group):
    r = admin_session.post(f"{API}/events", json={
        "group_id": shared_group["id"], "title": "TEST_Bday", "event_date": "1995-04-15", "kind": "birthday"
    })
    assert r.status_code == 200
    ev = r.json()
    assert ev["recurring_yearly"] is True

    r = admin_session.post(f"{API}/events", json={
        "group_id": shared_group["id"], "title": "TEST_Party", "event_date": "2026-09-10", "kind": "event"
    })
    assert r.status_code == 200

    r = user2_session.get(f"{API}/events")
    assert r.status_code == 200
    ids = [e["id"] for e in r.json()]
    assert ev["id"] in ids

    # non-creator cannot delete
    r = user2_session.delete(f"{API}/events/{ev['id']}")
    assert r.status_code == 403
    r = admin_session.delete(f"{API}/events/{ev['id']}")
    assert r.status_code == 200


# ---- Dashboard ----
def test_dashboard_summary(admin_session):
    r = admin_session.get(f"{API}/dashboard/summary")
    assert r.status_code == 200
    d = r.json()
    assert "groups" in d and "upcoming_meetups" in d and "upcoming_events" in d
    for e in d["upcoming_events"]:
        assert "days_until" in e and "next_date" in e
