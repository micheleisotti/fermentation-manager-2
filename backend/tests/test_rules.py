"""2.3.2: rules run by FM2 (time / threshold / event → pump pulse or setpoint)."""

import time

import pytest

from fm2 import rules as R
from fm2.models import Event
from tests.test_api import env, run_hours  # noqa: F401


def test_clean_rules():
    out = R.clean_rules([{"name": "Cool down", "trigger": {"type": "event", "event": "probably_finished"},
                          "action": {"type": "setpoint", "channel": "temperature", "value": 25}}])
    assert out[0]["id"] and out[0]["trigger"]["event"] == "probably_finished"
    with pytest.raises(R.RuleError):
        R.clean_rules([{"trigger": {"type": "time", "start_h": 1}, "action": {"type": "dose", "pump": 30, "seconds": 90, "max_total_ml": 5}}])
    with pytest.raises(R.RuleError):   # a dose needs a maximum total volume
        R.clean_rules([{"trigger": {"type": "time", "start_h": 1}, "action": {"type": "dose", "pump": 30, "seconds": 5}}])
    assert "every 30 min" in R.describe(R.clean_rules([{"trigger": {"type": "time", "start_h": 2, "every_min": 30},
                                                         "action": {"type": "dose", "pump": 30, "seconds": 5, "max_total_ml": 10}}])[0])


def _add_event(app, exp_id, kind):
    with app.state.sessions() as s:
        s.add(Event(experiment_id=exp_id, reactor_id="R1", kind=kind, severity="info", message=kind))
        s.commit()


def test_event_rule_changes_setpoint_within_limits_or_refuses(env):
    c, clock, app, drivers = env
    rules = [{"name": "Cool down", "trigger": {"type": "event", "event": "probably_finished"},
              "action": {"type": "setpoint", "channel": "temperature", "value": 25}},
             {"name": "Too cold", "trigger": {"type": "event", "event": "probably_finished"},
              "action": {"type": "setpoint", "channel": "temperature", "value": 4}}]
    e = c.post("/api/experiments", json={"name": "rules", "reactor_id": "R1", "rules": rules}).json()
    assert len(e["rules"]) == 2
    c.post(f"/api/experiments/{e['id']}/start")
    drivers["R1"].write_limits("temperature", 20, 40)
    run_hours(app, clock, 0.2)
    assert drivers["R1"].read().temperature_setpoint != 25          # nothing before the event
    _add_event(app, e["id"], "probably_finished")
    run_hours(app, clock, 0.05)
    assert drivers["R1"].read().temperature_setpoint == 25
    ev = c.get(f"/api/experiments/{e['id']}/events").json()
    assert any(x["kind"] == "rule_action" and "Cool down" in x["message"] for x in ev)
    assert any(x["kind"] == "rule_refused" and "outside the process limits" in x["message"] for x in ev)
    st = c.get(f"/api/experiments/{e['id']}").json()["rule_state"]
    assert all(v["done"] for v in st.values())
    run_hours(app, clock, 0.2)                                       # fired once only
    assert sum(1 for x in c.get(f"/api/experiments/{e['id']}/events").json() if x["kind"].startswith("rule_")) == 2


def test_time_rule_pulses_a_pump(env):
    c, clock, app, drivers = env
    rules = [{"name": "Feed", "trigger": {"type": "time", "start_h": 0.1, "every_min": 10, "times": 2},
              "action": {"type": "dose", "pump": 30, "seconds": 1, "max_total_ml": 5}}]
    e = c.post("/api/experiments", json={"name": "feed", "reactor_id": "R1", "rules": rules}).json()
    c.post(f"/api/experiments/{e['id']}/start")
    run_hours(app, clock, 0.12)
    assert drivers["R1"].prime_on.get(30) is True
    time.sleep(1.1)
    app.state.manual.check()
    assert drivers["R1"].prime_on.get(30) is False
    run_hours(app, clock, 0.4)
    time.sleep(1.1)
    app.state.manual.check()
    acts = [x for x in c.get(f"/api/experiments/{e['id']}/events").json() if x["kind"] == "rule_action"]
    assert len(acts) == 2                                            # times = 2
    assert c.patch(f"/api/experiments/{e['id']}", json={"rules": [{"trigger": {"type": "nope"}}]}).status_code == 422
