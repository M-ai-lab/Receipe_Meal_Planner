import os
import firebase_admin

from firebase_admin import credentials, auth
from dotenv import load_dotenv
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

load_dotenv()

if not firebase_admin._apps:
    cred = credentials.Certificate(
        os.getenv("FIREBASE_CREDENTIALS")
    )
    firebase_admin.initialize_app(cred)

security = HTTPBearer()


def verify_user(
    token: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        decoded_token = auth.verify_id_token(
            token.credentials
        )
        return decoded_token

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token"
        )
def verify_user_access(
    user_id: str,
    user: dict = Depends(verify_user)
):
    if user["uid"] != user_id:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    return user
def verify_admin(user: dict = Depends(verify_user)):
    if user.get("admin") is not True:
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )

    return user