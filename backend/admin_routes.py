import os
import secrets
from datetime import timedelta
from pathlib import Path
from functools import wraps
from werkzeug.utils import secure_filename

import chromadb
from dotenv import load_dotenv
from flask import (
    Blueprint,
    current_app,
    jsonify,
    request,
    session,
)
from werkzeug.security import check_password_hash


# ==================================================
# 1. CONFIGURATION
# ==================================================

PROJECT_ROOT = Path(__file__).resolve().parent.parent

ENV_FILE = PROJECT_ROOT / ".env"
RAW_DIR = PROJECT_ROOT / "data" / "raw"
PROCESSED_DIR = PROJECT_ROOT / "data" / "processed"
CHROMA_DIR = PROJECT_ROOT / "data" / "chroma_db"

ALLOWED_EXTENSIONS = {".pdf"}
MAX_UPLOAD_SIZE = 20 * 1024 * 1024  # 20 MB per PDF
COLLECTION_NAME = "college_documents"

load_dotenv(ENV_FILE)

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")

# Random CSRF token stored in the session after login.
CSRF_SESSION_KEY = "admin_csrf_token"


# ==================================================
# 2. ADMIN AUTHENTICATION
# ==================================================

def admin_required(function):
    """Protect an endpoint so only authenticated admins can access it."""

    @wraps(function)
    def wrapper(*args, **kwargs):
        if not session.get("is_admin"):
            return jsonify({
                "success": False,
                "error": "Admin login required.",
            }), 401

        return function(*args, **kwargs)

    return wrapper


def csrf_required(function):
    """Check a CSRF token on state-changing admin requests."""

    @wraps(function)
    def wrapper(*args, **kwargs):
        expected_token = session.get(CSRF_SESSION_KEY)
        provided_token = request.headers.get("X-CSRF-Token")

        if (
            not expected_token
            or not provided_token
            or not secrets.compare_digest(
                expected_token,
                provided_token,
            )
        ):
            return jsonify({
                "success": False,
                "error": "Invalid or missing CSRF token.",
            }), 403

        return function(*args, **kwargs)

    return wrapper


@admin_bp.route("/login", methods=["POST"])
def admin_login():
    """Authenticate the administrator using the configured password."""

    data = request.get_json(silent=True) or {}
    password = data.get("password")

    if not isinstance(password, str) or not password:
        return jsonify({
            "success": False,
            "error": "Please enter the admin password.",
        }), 400

    configured_password = os.getenv("ADMIN_PASSWORD")

    if not configured_password:
        current_app.logger.error(
            "ADMIN_PASSWORD is missing from the environment."
        )

        return jsonify({
            "success": False,
            "error": "Admin authentication is not configured.",
        }), 503

    # Plain-text comparison is used here because the current .env
    # stores a password directly. A hashed password can be introduced
    # before production deployment.
    if not secrets.compare_digest(password, configured_password):
        return jsonify({
            "success": False,
            "error": "Incorrect admin password.",
        }), 401

    # Rotate the session identifier/token state after successful login.
    session.clear()
    session.permanent = True
    session["is_admin"] = True
    session[CSRF_SESSION_KEY] = secrets.token_urlsafe(32)

    return jsonify({
        "success": True,
        "message": "Admin login successful.",
        "csrf_token": session[CSRF_SESSION_KEY],
    })


@admin_bp.route("/logout", methods=["POST"])
@admin_required
@csrf_required
def admin_logout():
    """Log out the administrator."""

    session.clear()

    return jsonify({
        "success": True,
        "message": "Admin logged out successfully.",
    })


@admin_bp.route("/session", methods=["GET"])
def admin_session():
    """Check whether the current browser session is authenticated."""

    authenticated = bool(session.get("is_admin"))

    return jsonify({
        "success": True,
        "authenticated": authenticated,
        "csrf_token": (
            session.get(CSRF_SESSION_KEY)
            if authenticated
            else None
        ),
    })


# ==================================================
# 3. DATABASE HELPERS
# ==================================================

def get_collection():
    """Open the existing ChromaDB collection."""

    if not CHROMA_DIR.exists():
        return None

    client = chromadb.PersistentClient(
        path=str(CHROMA_DIR)
    )

    try:
        return client.get_collection(
            name=COLLECTION_NAME
        )
    except Exception:
        return None


def get_processed_files():
    """List extracted text documents."""

    if not PROCESSED_DIR.exists():
        return []

    return sorted(
        path.name
        for path in PROCESSED_DIR.glob("*.txt")
        if path.is_file()
    )


def get_raw_files():
    """List raw PDF documents."""

    if not RAW_DIR.exists():
        return []

    return sorted(
        path.name
        for path in RAW_DIR.iterdir()
        if path.is_file()
        and path.suffix.lower() == ".pdf"
    )


# ==================================================
# 4. DASHBOARD STATISTICS
# ==================================================

@admin_bp.route("/dashboard", methods=["GET"])
@admin_required
def dashboard_stats():
    """Return basic document and knowledge-base statistics."""

    collection = get_collection()

    processed_files = get_processed_files()
    raw_files = get_raw_files()

    chunk_count = collection.count() if collection else 0

    return jsonify({
        "success": True,
        "statistics": {
            "uploaded_pdfs": len(raw_files),
            "processed_text_files": len(processed_files),
            "indexed_chunks": chunk_count,
        },
    })


# ==================================================
# 5. DOCUMENT LIST
# ==================================================

@admin_bp.route("/documents", methods=["GET"])
@admin_required
def list_documents():
    """Return uploaded PDFs and extracted text filenames."""

    raw_files = get_raw_files()
    processed_files = get_processed_files()

    return jsonify({
        "success": True,
        "documents": [
            {
                "filename": filename,
                "type": "pdf",
                "status": "uploaded",
                "size_bytes": (RAW_DIR / filename).stat().st_size,
            }
            for filename in raw_files
        ],
        "processed_documents": [
            {
                "filename": filename,
                "type": "text",
                "status": "processed",
                "size_bytes": (PROCESSED_DIR / filename).stat().st_size,
            }
            for filename in processed_files
        ],
    })


# ==================================================
# 6. ADMIN SYSTEM STATUS
# ==================================================

@admin_bp.route("/status", methods=["GET"])
@admin_required
def admin_status():
    """Return basic status information for the admin dashboard."""

    collection = get_collection()

    return jsonify({
        "success": True,
        "status": {
            "backend": "running",
            "knowledge_base": (
                "available"
                if collection is not None
                else "unavailable"
            ),
            "indexed_chunks": (
                collection.count()
                if collection is not None
                else 0
            ),
        },
    })

# ==================================================
# 7. UPLOAD COLLEGE DOCUMENTS
# ==================================================

@admin_bp.route("/documents/upload", methods=["POST"])
@admin_required
@csrf_required
def upload_document():
    """Upload a PDF to the raw document directory."""

    RAW_DIR.mkdir(parents=True, exist_ok=True)

    # Check whether a file was included in the request.
    uploaded_file = request.files.get("file")

    if uploaded_file is None or not uploaded_file.filename:
        return jsonify({
            "success": False,
            "error": "Please select a PDF file to upload.",
        }), 400

    # Validate the file extension.
    original_name = Path(uploaded_file.filename).name
    safe_name = secure_filename(original_name)

    if not safe_name:
        return jsonify({
            "success": False,
            "error": "The filename is invalid.",
        }), 400

    if Path(safe_name).suffix.lower() not in ALLOWED_EXTENSIONS:
        return jsonify({
            "success": False,
            "error": "Only PDF files are allowed.",
        }), 400

    # Avoid overwriting an existing document.
    destination = RAW_DIR / safe_name

    if destination.exists():
        return jsonify({
            "success": False,
            "error": (
                "A document with this filename already exists. "
                "Rename the file and try again."
            ),
        }), 409

    # Read the upload and enforce the size limit.
    uploaded_file.stream.seek(0, os.SEEK_END)
    file_size = uploaded_file.stream.tell()
    uploaded_file.stream.seek(0)

    if file_size == 0:
        return jsonify({
            "success": False,
            "error": "The selected file is empty.",
        }), 400

    if file_size > MAX_UPLOAD_SIZE:
        return jsonify({
            "success": False,
            "error": "The PDF must be 20 MB or smaller.",
        }), 413

    try:
        uploaded_file.save(destination)

        return jsonify({
            "success": True,
            "message": "PDF uploaded successfully.",
            "document": {
                "filename": safe_name,
                "type": "pdf",
                "status": "uploaded",
                "size_bytes": file_size,
            },
        }), 201

    except OSError:
        current_app.logger.exception(
            "Failed to save an uploaded college document."
        )

        return jsonify({
            "success": False,
            "error": "The server could not save the PDF.",
        }), 500