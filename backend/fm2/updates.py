"""
Updates from the app (2.3.2). Manual only: FM2 checks GitHub for a newer release and says so; an
administrator presses "Update now". The service cannot replace and restart itself, so it hands the job
to a Windows scheduled task ("FM2 Update", created once with deploy/windows/install-update-task.ps1)
that runs deploy/windows/update-from-app.ps1 as SYSTEM: update to the release tag, restart, health
check, and back to the previous version if the new one does not start. The result is written to
data/update-status.json and reported by the service at its next start.
"""

from __future__ import annotations

import json
import logging
import os
import re
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import httpx

from . import __version__
from .citation import URL

log = logging.getLogger(__name__)

TASK_NAME = "FM2 Update"
API = URL.replace("https://github.com/", "https://api.github.com/repos/") + "/releases/latest"
CHECK_EVERY_S = 6 * 3600


def parse_version(v: str) -> tuple[int, ...]:
    nums = re.findall(r"\d+", v or "")
    return tuple(int(x) for x in nums[:3]) or (0,)


def newer(latest: Optional[str], current: str = __version__) -> bool:
    return bool(latest) and parse_version(latest) > parse_version(current)


class Updates:
    def __init__(self, data_dir: Path, client: Optional[httpx.Client] = None):
        self.data_dir = Path(data_dir)
        self.client = client
        self.latest: Optional[dict] = None
        self.checked_at: Optional[float] = None
        self.error: Optional[str] = None

    # -- release check -------------------------------------------------------------------------
    def check(self, force: bool = False) -> None:
        if not force and self.checked_at and time.monotonic() - self.checked_at < CHECK_EVERY_S:
            return
        self.checked_at = time.monotonic()
        try:
            c = self.client or httpx.Client(timeout=10, headers={"Accept": "application/vnd.github+json"})
            r = c.get(API)
            r.raise_for_status()
            j = r.json()
            self.latest = {"tag": j.get("tag_name", ""), "version": (j.get("tag_name") or "").lstrip("v"),
                           "name": j.get("name") or j.get("tag_name") or "", "notes": (j.get("body") or "")[:4000],
                           "url": j.get("html_url") or URL, "published": j.get("published_at")}
            self.error = None
        except Exception as e:      # offline, rate limit...: say so, keep the last answer
            self.error = f"could not check GitHub ({e.__class__.__name__})"
            log.info("update check: %s", e)

    # -- the Windows task ----------------------------------------------------------------------
    @staticmethod
    def task_installed() -> bool:
        if os.name != "nt":
            return False
        try:
            return subprocess.run(["schtasks", "/Query", "/TN", TASK_NAME], capture_output=True, timeout=10).returncode == 0
        except Exception:
            return False

    @property
    def request_file(self) -> Path:
        return self.data_dir / "update-request.json"

    @property
    def status_file(self) -> Path:
        return self.data_dir / "update-status.json"

    def status(self) -> Optional[dict]:
        try:
            return json.loads(self.status_file.read_text(encoding="utf-8-sig"))
        except Exception:
            return None

    def start(self, tag: str, by: str) -> None:
        """Write the request and start the task (returns at once: the task stops this service)."""
        self.request_file.write_text(json.dumps({"ref": tag, "by": by, "from": __version__,
                                                 "at": datetime.now(timezone.utc).isoformat()}), encoding="utf-8")
        r = subprocess.run(["schtasks", "/Run", "/TN", TASK_NAME], capture_output=True, text=True, timeout=20)
        if r.returncode != 0:
            raise RuntimeError((r.stderr or r.stdout or "schtasks failed").strip())

    def take_result(self) -> Optional[dict]:
        """At start-up: the result of an update not reported yet (then marked as reported)."""
        st = self.status()
        if not st or st.get("reported") or st.get("state") not in ("done", "failed"):
            return None
        st["reported"] = True
        try:
            self.status_file.write_text(json.dumps(st), encoding="utf-8")
        except Exception:
            log.warning("could not mark the update result as reported")
        return st
