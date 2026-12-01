"""2.3.2: growth phases from buffer dosing, online (events) and in the analysis."""

import numpy as np

from fm2 import acquisition
from fm2.analysis.base_dosing import PhaseParams, detect_phases
from tests.test_api import env, run_hours  # noqa: F401  (fixture)


def test_detect_phases_on_a_logistic_run():
    t = np.arange(0, 20, 5 / 3600)
    c = 40 / (1 + np.exp(-0.8 * (t - 8)))
    c = np.floor((c - c[0]) * 10) / 10                        # discrete doses of 0.1 mL
    ph = 6.8 - 0.6 * np.clip((t - 1) / 3, 0, 1)
    p = detect_phases(t, c, t, ph)
    assert abs(p.t_acid_h - 2.25) < 0.1                       # 0.25 below 6.8
    assert p.t_exp_h < 5 < p.t_exp_found_h + 2
    assert abs(p.t_exp_end_h - 8.0) < 0.5                     # peak rate at the inflection point
    assert detect_phases(t, np.zeros_like(t)).t_exp_h is None   # no dosing: nothing


def test_phase_events_online_and_in_analysis(env, monkeypatch):
    c, clock, app, drivers = env
    monkeypatch.setattr(acquisition, "PHASE_CHECK_S", 0.0)
    e = c.post("/api/experiments", json={"name": "phases", "reactor_id": "R1"}).json()
    c.post(f"/api/experiments/{e['id']}/start")
    run_hours(app, clock, 16, step_min=5)
    ev = {x["kind"]: x for x in c.get(f"/api/experiments/{e['id']}/events").json()}
    assert "phase_exponential" in ev and "phase_exp_end" in ev
    assert ev["phase_exponential"]["t_h"] < ev["phase_exp_end"]["t_h"]
    s = c.get(f"/api/experiments/{e['id']}/analysis").json()["summary"]
    assert abs(s["t_exp_h"] - ev["phase_exponential"]["t_h"]) < 0.01
    tl = c.get(f"/api/experiments/{e['id']}/timeline").json()
    assert sum(1 for x in tl if x["category"] == "detected") >= 2
