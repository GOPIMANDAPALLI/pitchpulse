import argparse
import asyncio
from sqlalchemy import select

from app.auth import hash_password
from app.db import AsyncSessionLocal
from app.models import User


async def create_admin_user(email: str, password: str, name: str) -> None:
    normalized = email.strip().lower()
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(User).where(User.email == normalized))
        existing = res.scalar_one_or_none()
        if existing:
            existing.role = "admin"
            existing.password_hash = hash_password(password)
            existing.name = name
            await db.commit()
            print(f"Updated existing user {normalized} to admin.")
            return

        user = User(
            email=normalized,
            name=name,
            password_hash=hash_password(password),
            role="admin",
        )
        db.add(user)
        await db.commit()
        print(f"Created admin user {normalized}.")


def main() -> None:
    parser = argparse.ArgumentParser(description="PitchPulse server-side admin CLI")
    sub = parser.add_subparsers(dest="command", required=True)
    adm = sub.add_parser("create-admin", help="Create or promote an admin user")
    adm.add_argument("--email", required=True)
    adm.add_argument("--password", required=True)
    adm.add_argument("--name", default="Match Admin")

    args = parser.parse_args()
    if args.command == "create-admin":
        asyncio.run(create_admin_user(args.email, args.password, args.name))


if __name__ == "__main__":
    main()
