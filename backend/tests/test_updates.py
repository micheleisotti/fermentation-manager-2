"""2.3.2: manual updates from the app (release check, refusal during experiments)."""

import httpx
import pytest
from fastapi.testclient import TestClient

from fm2 import __version__
from fm2.api.app import create_app
from fm2.config import Settings
from fm2.drivers.simulator import FakeClock, SimulatedController
from fm2.updates import Updates, newer


def test_version_compare():
    assert newer("2.10.0", "2.9.9") and newer("v2.3.3", "2.3.2") and not newer("2.3.2", "2.3.2") and not newer(None, "1")


@pytest.fixture()
def env(tmp_path):
    clock = FakeClock()
    app = create_app(Settings(data_dir=tmp_path), drivers={"R1": SimulatedController("R1", clock=clock)}, clock=clock,
                     start_acquisition=False, db_path=tmp_path / "t.db")
    def handler(req):
        return httpx.Response(200, json={"tag_name": "v99.0.0", "name": "FM2 99", "body": "notes", "html_url": "https://x"})
    app.state.updates.client = httpx.Client(transport=httpx.MockTransport(handler))
    return TestClient(app), app, tmp_path


def test_update_available_and_refused_during_experiment(env):
    c, app, tmp = env
    u = c.get("/api/system/update?check=true").json()
    assert u["current"] == __version__ and u["available"] and u["latest"]["version"] == "99.0.0"
    assert u["task_installed"] is False and u["can_update"] is False         # not Windows here
    assert any(e["kind"] == "update_available" for e in c.get("/api/events/recent").json())
    e = c.post("/api/experiments", json={"name": "x", "reactor_id": "R1"}).json()
    c.post(f"/api/experiments/{e['id']}/start")
    assert "in progress" in c.get("/api/system/update").json()["blocked"]
    assert c.post("/api/system/update").status_code == 409


def test_result_reported_once(tmp_path):
    up = Updates(tmp_path)
    up.status_file.write_text('{"state": "done", "from": "2.3.1", "to": "2.3.2", "by": "Anna", "reported": false}')
    assert up.take_result()["to"] == "2.3.2" and up.take_result() is None
