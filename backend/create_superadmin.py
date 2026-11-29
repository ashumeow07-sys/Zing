
from getpass import getpass

from dotenv import load_dotenv
from sqlalchemy.orm import Session

from database import Base, engine, SessionLocal
import models
from admin_models import AdminUser
from pwdlib import PasswordHash


load_dotenv()

Base.metadata.create_all(bind=engine)

USERNAME = "Meowji"
password_hasher = PasswordHash.recommended()


def main():
    db: Session = SessionLocal()

    try:
        existing = db.query(AdminUser).filter(
            AdminUser.username == USERNAME
        ).first()

        if existing:
            print(f"An account named {USERNAME} already exists.")
            print("No account was changed.")
            return

        password = getpass("Create your Meowji password: ")
        confirmation = getpass("Confirm your password: ")

        if len(password) < 12:
            print("Password must contain at least 12 characters.")
            return

        if password != confirmation:
            print("Passwords do not match.")
            return

        admin = AdminUser(
            username=USERNAME,
            password_hash=password_hasher.hash(password),
            role="super_admin",
            is_active=True,
        )

        db.add(admin)
        db.commit()

        print("\nSuper Admin created successfully!")
        print(f"Username: {USERNAME}")
        print("Password: securely hashed and stored.")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
