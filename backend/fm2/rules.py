"""
Rules (2.3.2): actions FM2 runs by itself during a fermentation, set in planning.

A rule = a trigger + an action.
- Triggers: "time" (from t = start_h, once or every N min), "threshold" (a probe above/below a value, with a
  minimum gap between actions), "event" (a detected event: acidification, exponential phase, end of the
  exponential phase, fermentation probably finished, setpoint reached; then once or every N min).
- Actions: "dose" (a pump pulse of N s through the prime command, on a pump not used by a loop, up to a
  maximum total volume) or "setpoint" (a new setpoint, refused with a notification when outside the process
  limits set on the controller at that moment).

Rules run only while the experiment is fermenting (not while preparing), on the lab PC. The controller does not
stop a pump started by FM2: if the lab PC or FM2 stop during a pulse, the pump keeps running until it is
stopped on the controller's display (stated in planning, at Start and in the manual).
"""

from __future__ import annotations

import logging
import secrets
import threading
from datetime import datetime
from typing import Callable, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from .drivers.base import DriverError
from .models import Event, Experiment, SetpointCommand

log = logging.getLogger(__name__)

EVENTS = {"phase_acidification": "Acidification started", "phase_exponential": "Exponential phase",
          "phase_exp_end": "End of the exponential phase", "probably_finished": "Fermentation probably finished",
          "setpoint_reached": "Setpoint reached"}
PROBES = {"ph": ("ph", "pH", ""), "temperature": ("temperature", "T", " °C"), "do2": ("do2", "dO2", " %"),
          "stirrer": ("stirrer", "Stirrer", " rpm")}
SETPOINT_CHANNELS = ("temperature", "ph", "stirrer", "do2")
PUMP_IDS = range(22, 31)
MAX_PULSE_S = 30.0
MAX_RULES = 10


class RuleError(ValueError):
    pass


def _num(d: dict, k: str, lo: float, hi: float, required: bool = True) -> Optional[float]:
    v = d.get(k)
    if v is None or v == "":
        if required:
            raise RuleError(f"{k}: missing")
        return None
    try:
        x = float(v)
    except (TypeError, ValueError):
        raise RuleError(f"{k}: not a number")
    if not (lo <= x <= hi):
        raise RuleError(f"{k}: {x:g} outside {lo:g}–{hi:g}")
    return x


def clean_rules(rules) -> Optional[list]:
    """Validate the rules of a plan; unknown keys are dropped. Raises RuleError."""
    if rules is None:
        return None
    if not isinstance(rules, list) or len(rules) > MAX_RULES:
        raise RuleError(f"rules: a list of at most {MAX_RULES}")
    out = []
    for i, r in enumerate(rules):
        if not isinstance(r, dict):
            raise RuleError("rule: not an object")
        name = str(r.get("name") or f"Rule {i + 1}").strip()[:80]
        tr, ac = r.get("trigger") or {}, r.get("action") or {}
        tt = tr.get("type")
        if tt == "time":
            trig = {"type": "time", "start_h": _num(tr, "start_h", 0, 1000),
                    "every_min": _num(tr, "every_min", 1, 10000, False), "times": _num(tr, "times", 1, 1000, False)}
        elif tt == "threshold":
            if tr.get("probe") not in PROBES or tr.get("op") not in ("above", "below"):
                raise RuleError(f"{name}: choose a probe and above/below")
            trig = {"type": "threshold", "probe": tr["probe"], "op": tr["op"], "value": _num(tr, "value", -1e6, 1e6),
                    "gap_min": _num(tr, "gap_min", 1, 10000), "times": _num(tr, "times", 1, 1000, False)}
        elif tt == "event":
            if tr.get("event") not in EVENTS:
                raise RuleError(f"{name}: choose an event")
            trig = {"type": "event", "event": tr["event"], "every_min": _num(tr, "every_min", 1, 10000, False),
                    "times": _num(tr, "times", 1, 1000, False)}
        else:
            raise RuleError(f"{name}: choose a trigger (time, threshold or event)")
        at = ac.get("type")
        if at == "dose":
            pump = int(_num(ac, "pump", min(PUMP_IDS), max(PUMP_IDS)))
            act = {"type": "dose", "pump": pump, "seconds": _num(ac, "seconds", 1, MAX_PULSE_S),
                   "max_total_ml": _num(ac, "max_total_ml", 0.1, 5000)}
        elif at == "setpoint":
            if ac.get("channel") not in SETPOINT_CHANNELS:
                raise RuleError(f"{name}: choose the setpoint to change")
            act = {"type": "setpoint", "channel": ac["channel"], "value": _num(ac, "value", -1000, 10000)}
            if trig["type"] != "event" or trig.get("every_min"):
                trig["times"] = 1.0 if trig["type"] != "threshold" else (trig.get("times") or 1.0)
        else:
            raise RuleError(f"{name}: choose an action (dose or setpoint)")
        rid = str(r.get("id") or secrets.token_hex(4))[:12]
        out.append({"id": rid, "name": name, "enabled": bool(r.get("enabled", True)), "trigger": trig, "action": act})
    return out


def describe(r: dict) -> str:
    t, a = r["trigger"], r["action"]
    if t["type"] == "time":
        when = f"from {t['start_h']:g} h" + (f", every {t['every_min']:g} min" if t.get("every_min") else "")
    elif t["type"] == "threshold":
        p = PROBES[t["probe"]]
        when = f"when {p[1]} is {t['op']} {t['value']:g}{p[2]} (at most every {t['gap_min']:g} min)"
    else:
        when = f"at '{EVENTS[t['event']]}'" + (f", then every {t['every_min']:g} min" if t.get("every_min") else "")
    if a["type"] == "dose":
        what = f"pump {a['pump']} for {a['seconds']:g} s (max {a['max_total_ml']:g} mL)"
    else:
        what = f"{a['channel']} setpoint → {a['value']:g}"
    return f"{when}: {what}"


def _limits(snap, channel: str) -> tuple[Optional[float], Optional[float]]:
    if channel == "ph":
        return snap.ph_low_limit, snap.ph_high_limit
    if channel == "temperature":
        return snap.temperature_low_limit, snap.temperature_high_limit
    x = snap.extra or {}
    return x.get(f"{channel}_low_limit"), x.get(f"{channel}_high_limit")


def _probe(snap, probe: str) -> Optional[float]:
    if probe in ("ph", "temperature", "stirrer"):
        return getattr(snap, probe)
    return (snap.extra or {}).get(probe)


class RuleEngine:
    """Called by Acquisition at each reading of a fermenting experiment with rules."""

    def __init__(self, manual, drivers: dict, alert_state_for: Callable, ranges: Callable[[], dict]):
        self.manual = manual
        self.drivers = drivers
        self.alert_state_for = alert_state_for
        self.ranges = ranges
        self._ml: dict[tuple[int, str], list] = {}      # pulse volumes reported by the pumps, merged at the next tick
        self._lock = threading.Lock()

    def add_ml(self, experiment_id: int, rule_id: str, ml: Optional[float]) -> None:
        """Called when a pulse ends (pump thread): only the acquisition thread writes rule_state."""
        with self._lock:
            self._ml.setdefault((experiment_id, rule_id), []).append(ml)

    def tick(self, s: Session, exp: Experiment, snap, t_h: float, now: datetime) -> list[Event]:
        rules = [r for r in (exp.rules or []) if r.get("enabled", True)]
        if not rules or snap is None:
            return []
        state = dict(exp.rule_state or {})
        changed = False
        with self._lock:
            for (eid, rid), vols in list(self._ml.items()):
                if eid != exp.id:
                    continue
                st = dict(state.get(rid) or {"runs": 0, "last_h": None, "total_ml": 0.0, "done": False})
                st["total_ml"] = round(st.get("total_ml", 0.0) + sum(v or 0.0 for v in vols), 3)
                st["unmeasured_pulses"] = st.get("unmeasured_pulses", 0) + sum(1 for v in vols if v is None)
                state[rid] = st
                del self._ml[(eid, rid)]
                changed = True
        out: list[Event] = []
        for r in rules:
            st = dict(state.get(r["id"]) or {"runs": 0, "last_h": None, "total_ml": 0.0, "done": False})
            if st.get("done"):
                continue
            due, why = self._due(s, exp, r, st, snap, t_h)
            if not due:
                continue
            st["runs"] = st.get("runs", 0) + 1
            st["last_h"] = t_h
            ev = self._act(s, exp, r, st, snap, t_h, now, why)
            if ev is not None:
                out.append(ev)
            t = r["trigger"]
            if t.get("times") and st["runs"] >= t["times"]:
                st["done"] = True
            if t["type"] == "event" and not t.get("every_min"):
                st["done"] = True
            state[r["id"]] = st
            changed = True
        if changed:
            exp.rule_state = state
        return out

    def _due(self, s: Session, exp: Experiment, r: dict, st: dict, snap, t_h: float) -> tuple[bool, str]:
        t = r["trigger"]
        last = st.get("last_h")
        if t["type"] == "time":
            if t_h < t["start_h"]:
                return False, ""
            if last is None:
                return True, f"t = {t_h:.2f} h"
            return bool(t.get("every_min")) and (t_h - last) * 60 >= t["every_min"], f"every {t.get('every_min') or 0:g} min"
        if t["type"] == "threshold":
            v = _probe(snap, t["probe"])
            if v is None:
                return False, ""
            hit = v > t["value"] if t["op"] == "above" else v < t["value"]
            if not hit or (last is not None and (t_h - last) * 60 < t["gap_min"]):
                return False, ""
            p = PROBES[t["probe"]]
            return True, f"{p[1]} {v:g}{p[2]} {t['op']} {t['value']:g}{p[2]}"
        kinds = ("setpoint_reached", "already_at_setpoint") if t["event"] == "setpoint_reached" else (t["event"],)
        ev = s.scalar(select(Event).where(Event.experiment_id == exp.id, Event.kind.in_(kinds)).order_by(Event.at))
        if ev is None:
            return False, ""
        if last is None:
            return True, EVENTS[t["event"]].lower()
        return bool(t.get("every_min")) and (t_h - last) * 60 >= t["every_min"], f"every {t.get('every_min') or 0:g} min"

    def _event(self, s: Session, exp: Experiment, kind: str, severity: str, msg: str, t_h: float, now: datetime) -> Event:
        row = Event(experiment_id=exp.id, reactor_id=exp.reactor_id, kind=kind, severity=severity, message=msg, t_h=t_h, at=now)
        s.add(row)
        return row

    def _act(self, s, exp, r, st, snap, t_h, now, why) -> Optional[Event]:
        a, name, rid = r["action"], r["name"], exp.reactor_id
        if a["type"] == "setpoint":
            ch, val = a["channel"], float(a["value"])
            lo, hi = _limits(snap, ch)
            unit = PROBES[ch][2]
            if (lo is not None and val < lo) or (hi is not None and val > hi):
                st["done"] = True
                return self._event(s, exp, "rule_refused", "alert",
                                   f"{rid}: rule '{name}' ({why}) not applied — {ch} setpoint {val:g}{unit} is outside the "
                                   f"process limits on the controller ({lo if lo is not None else '—'}–{hi if hi is not None else '—'}{unit}). "
                                   "Change the limits or the setpoint by hand.", t_h, now)
            rng = (self.ranges() or {}).get(ch)
            if rng is not None and not (rng.minimum <= val <= rng.maximum):
                st["done"] = True
                return self._event(s, exp, "rule_refused", "alert",
                                   f"{rid}: rule '{name}': {ch} setpoint {val:g}{unit} outside the allowed range "
                                   f"{rng.minimum:g}–{rng.maximum:g}{unit} (Settings › Remote access): not applied.", t_h, now)
            drv = self.drivers[rid]
            old = snap.setpoint(ch) if ch in ("ph", "temperature", "stirrer") else (snap.extra or {}).get("do2_setpoint")
            try:
                if ch in ("ph", "temperature", "stirrer"):
                    st_alert = self.alert_state_for(exp.id, rid, False)
                    st_alert.expect_setpoint(ch, val)
                    drv.write_setpoint(ch, val)
                    rb = drv.read().setpoint(ch)
                else:
                    rb = drv.write_channel_values(ch, val, None, None).get("setpoint")
            except DriverError as ex:
                s.add(SetpointCommand(experiment_id=exp.id, reactor_id=rid, parameter=ch, old_value=old, requested_value=val,
                                      status="error", message=str(ex)[:300], origin="rule", author=f"rule: {name}"))
                return self._event(s, exp, "rule_error", "alert", f"{rid}: rule '{name}': {ch} setpoint not written ({ex})", t_h, now)
            ok = rb is not None and abs(rb - val) < 1e-6
            s.add(SetpointCommand(experiment_id=exp.id, reactor_id=rid, parameter=ch, old_value=old, requested_value=val,
                                  readback_value=rb, status="confirmed" if ok else "mismatch",
                                  message="" if ok else "read-back differs", origin="rule", author=f"rule: {name}"))
            return self._event(s, exp, "rule_action", "info" if ok else "alert",
                               f"{rid}: rule '{name}' ({why}): {ch} setpoint {old if old is not None else '—'} → {val:g}{unit}"
                               + ("" if ok else " — NOT confirmed by the controller"), t_h, now)
        # dose
        if st.get("total_ml", 0.0) >= a["max_total_ml"]:
            st["done"] = True
            return self._event(s, exp, "rule_action", "info",
                               f"{rid}: rule '{name}': maximum volume reached ({st['total_ml']:.1f} of {a['max_total_ml']:g} mL), rule stopped", t_h, now)
        try:
            self.manual.pulse(rid, int(a["pump"]), float(a["seconds"]), author=f"rule: {name}",
                              tag={"experiment_id": exp.id, "rule_id": r["id"]})
        except Exception as ex:          # refused (pump under loop control, interlocked...) or not written
            return self._event(s, exp, "rule_refused" if "not started" in str(ex) else "rule_error", "alert",
                               f"{rid}: rule '{name}' ({why}): pump {a['pump']} not started — {ex}", t_h, now)
        return self._event(s, exp, "rule_action", "info",
                           f"{rid}: rule '{name}' ({why}): pump {a['pump']} on for {a['seconds']:g} s", t_h, now)
