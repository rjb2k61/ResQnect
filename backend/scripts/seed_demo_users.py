"""Seed the 7 auto-confirmed demo users and link their profiles in Supabase."""
import os
from pathlib import Path
import sys

from dotenv import load_dotenv
from supabase import create_client

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")
load_dotenv(BACKEND_DIR.parent / ".env")

DEMO_USERS = [
    ("gov@resqnect.demo", "District Control Room", "government", None, None),
    ("alpha@resqnect.demo", "Alpha Operator", "ngo", "ngo-alpha", None),
    ("beta@resqnect.demo", "Beta Operator", "ngo", "ngo-beta", None),
    ("gamma@resqnect.demo", "Gamma Operator", "ngo", "ngo-gamma", None),
    ("repc@resqnect.demo", "Village C Rep", "village_rep", None, "village-c"),
    ("repd@resqnect.demo", "Village D Rep", "village_rep", None, "village-d"),
    ("repe@resqnect.demo", "Village E Rep", "village_rep", None, "village-e"),
]


def main() -> int:
    url = os.getenv("SUPABASE_URL", "").strip()
    key = (
        os.getenv("SUPABASE_SECRET_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY") or ""
    ).strip()
    password = os.getenv("DEMO_USER_PASSWORD", "ResQnectDemo!2026")

    if not url or not key:
        print("ERROR: SUPABASE_URL and SUPABASE_SECRET_KEY must be set.", file=sys.stderr)
        return 1

    sb = create_client(url, key)
    existing_users = sb.auth.admin.list_users()
    by_email = {u.email: u.id for u in existing_users if getattr(u, "email", None)}

    for email, full_name, role, ngo_id, village_id in DEMO_USERS:
        user_id = by_email.get(email)
        if not user_id:
            created = sb.auth.admin.create_user(
                {
                    "email": email,
                    "password": password,
                    "email_confirm": True,
                    "user_metadata": {"full_name": full_name},
                }
            )
            user_id = created.user.id
            print(f"Created auth user: {email} ({user_id})")
        else:
            print(f"Found existing auth user: {email} ({user_id})")

        sb.table("profiles").upsert(
            {
                "id": user_id,
                "full_name": full_name,
                "role": role,
                "ngo_id": ngo_id,
                "village_id": village_id,
                "verified": True,
            },
            on_conflict="id",
        ).execute()
        print(f"Upserted verified profile for {email} -> {role}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
