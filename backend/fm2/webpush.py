"""
Web push (2.3.2): notifications straight to the app on phones (Android; iPhone with the app on the Home
screen) and desktop browsers, without ntfy or Telegram.

The PC signs each message with its own VAPID key (data/vapid-private.pem, made once) and sends it to the
push service of the browser (Google, Apple, Mozilla), which delivers it even with the app closed. The
devices that asked for notifications are kept in data/push-subscriptions.json; a device the push
service no longer knows (404/410) is removed.
"""

from __future__ import annotations

import base64
import json
import logging
import threading
import time
from pathlib import Path
from typing import Optional

# VAPID "sub" (contact): py_vapid accepts only mailto: or a bare https host; no personal e-mail here
VAPID_SUB = "https://github.com"

log = logging.getLogger(__name__)


def _b64url(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode("ascii")


class PushStore:
    def __init__(self, data_dir: Path):
        self.dir = Path(data_dir)
        self.key_file = self.dir / "vapid-private.pem"
        self.subs_file = self.dir / "push-subscriptions.json"
        self._lock = threading.Lock()
        self._public: Optional[str] = None

    # -- key -------------------------------------------------------------------------------------
    def public_key(self) -> str:
        """Application server key for PushManager.subscribe (base64url, uncompressed P-256 point)."""
        if self._public:
            return self._public
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        with self._lock:
            if self.key_file.exists():
                key = serialization.load_pem_private_key(self.key_file.read_bytes(), password=None)
            else:
                key = ec.generate_private_key(ec.SECP256R1())
                self.dir.mkdir(parents=True, exist_ok=True)
                self.key_file.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                                            serialization.NoEncryption()))
            raw = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
        self._public = _b64url(raw)
        return self._public

    # -- devices -----------------------------------------------------------------------------------
    def all(self) -> list[dict]:
        with self._lock:
            try:
                return json.loads(self.subs_file.read_text(encoding="utf-8"))
            except Exception:
                return []

    def _save(self, subs: list[dict]) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        tmp = self.subs_file.with_suffix(".tmp")
        tmp.write_text(json.dumps(subs, indent=1), encoding="utf-8")
        tmp.replace(self.subs_file)

    def add(self, sub: dict, label: str, user: str, alerts_only: bool = False) -> dict:
        ep = sub.get("endpoint", "")
        keys = sub.get("keys") or {}
        if not ep.startswith("https://") or not keys.get("p256dh") or not keys.get("auth"):
            raise ValueError("not a push subscription")
        with self._lock:
            try:
                subs = json.loads(self.subs_file.read_text(encoding="utf-8"))
            except Exception:
                subs = []
            subs = [s for s in subs if s["endpoint"] != ep]
            row = {"id": _b64url(ep.encode())[-16:], "endpoint": ep, "keys": {"p256dh": keys["p256dh"], "auth": keys["auth"]},
                   "label": label[:80] or "Device", "user": user, "alerts_only": bool(alerts_only),
                   "added": time.strftime("%Y-%m-%dT%H:%M:%S"), "last_error": None}
            subs.append(row)
            self._save(subs)
        return row

    def remove(self, sid: Optional[str] = None, endpoint: Optional[str] = None) -> bool:
        with self._lock:
            try:
                subs = json.loads(self.subs_file.read_text(encoding="utf-8"))
            except Exception:
                return False
            keep = [s for s in subs if s["id"] != sid and s["endpoint"] != endpoint]
            if len(keep) == len(subs):
                return False
            self._save(keep)
            return True

    def _note_error(self, sid: str, err: Optional[str]) -> None:
        with self._lock:
            try:
                subs = json.loads(self.subs_file.read_text(encoding="utf-8"))
            except Exception:
                return
            for s in subs:
                if s["id"] == sid:
                    s["last_error"] = err
            self._save(subs)

    # -- sending -----------------------------------------------------------------------------------
    def send(self, title: str, body: str, severity: str = "info", url: str = "/", only: Optional[str] = None) -> tuple[int, list[str]]:
        """Send to every device (or one, `only` = id). Returns (sent, errors). Never raises."""
        try:
            from pywebpush import WebPushException, webpush
        except ImportError:
            return 0, ["pywebpush is not installed (update the Python packages)"]
        self.public_key()
        payload = json.dumps({"title": title, "body": body, "severity": severity, "url": url, "tag": f"fm2-{severity}"})
        sent, errors = 0, []
        for s in self.all():
            if only and s["id"] != only:
                continue
            if s.get("alerts_only") and severity != "alert" and not only:
                continue
            try:
                webpush(subscription_info={"endpoint": s["endpoint"], "keys": s["keys"]}, data=payload,
                        vapid_private_key=str(self.key_file), vapid_claims={"sub": VAPID_SUB}, ttl=6 * 3600, timeout=10)
                sent += 1
                if s.get("last_error"):
                    self._note_error(s["id"], None)
            except WebPushException as e:
                code = getattr(e.response, "status_code", None)
                if code in (404, 410):          # the browser dropped this subscription: forget the device
                    self.remove(sid=s["id"])
                    errors.append(f"{s['label']}: no longer registered, removed")
                else:
                    self._note_error(s["id"], f"HTTP {code}" if code else str(e)[:120])
                    errors.append(f"{s['label']}: {str(e)[:120]}")
            except Exception as e:
                self._note_error(s["id"], str(e)[:120])
                errors.append(f"{s['label']}: {str(e)[:120]}")
        return sent, errors
