"""2.3.2: web push to the app (devices, sending, dropped subscriptions)."""

import pytest
from fastapi.testclient import TestClient

from fm2.api.app import create_app
from fm2.config import Settings
from fm2.drivers.simulator import FakeClock, SimulatedController

SUB = {"endpoint": "https://push.example/abc", "keys": {"p256dh": "BPx", "auth": "au"}}


@pytest.fixture()
def env(tmp_path, monkeypatch):
    clock = FakeClock()
    app = create_app(Settings(data_dir=tmp_path), drivers={"R1": SimulatedController("R1", clock=clock)}, clock=clock,
                     start_acquisition=False, db_path=tmp_path / "t.db")
    sent = []

    class Resp:
        status_code = 410

    import pywebpush

    def fake(subscription_info, data, **kw):
        if subscription_info["endpoint"].endswith("gone"):
            raise pywebpush.WebPushException("gone", response=Resp())
        sent.append((subscription_info["endpoint"], data))
    monkeypatch.setattr(pywebpush, "webpush", fake)
    return TestClient(app), app, sent


def test_subscribe_send_and_cleanup(env):
    c, app, sent = env
    key = c.get("/api/push").json()["public_key"]
    assert len(key) > 80                                            # uncompressed P-256 point, base64url
    assert c.post("/api/push/subscribe", json={"subscription": {"endpoint": "x"}}).status_code == 422
    d = c.post("/api/push/subscribe", json={"subscription": SUB, "label": "Android · Chrome"}).json()
    c.post("/api/push/subscribe", json={"subscription": {**SUB, "endpoint": "https://push.example/gone"}, "label": "old"})
    assert len(c.get("/api/push").json()["devices"]) == 2
    r = c.post("/api/push/test", json={}).json()
    assert r["sent"] == 1 and any("removed" in e for e in r["errors"])
    assert [x["label"] for x in c.get("/api/push").json()["devices"]] == ["Android · Chrome"]
    assert sent[0][0] == SUB["endpoint"] and "FM2 test" in sent[0][1]
    assert c.post("/api/push/unsubscribe", json={"id": d["id"]}).json()["removed"] is True
    assert c.get("/api/push").json()["devices"] == []
