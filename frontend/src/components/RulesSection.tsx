/**
 * Planning › Rules (2.3.2): what FM2 does by itself during the fermentation. A rule = a trigger (time, a probe
 * above/below a value, a detected event) + an action (a pump pulse, or a new setpoint). Rules run on the lab PC
 * while the experiment is fermenting; see backend fm2/rules.py.
 */
import { useState } from "react";
import type { LoopActuator, Rule, RuleAction, RuleState, RuleTrigger } from "../api";
import { SidePanel } from "./SidePanels";
import { Icon } from "./ui";

export const RULE_EVENTS: Record<string, string> = {
  probably_finished: "Fermentation probably finished", phase_exp_end: "End of the exponential phase",
  phase_exponential: "Exponential phase", phase_acidification: "Acidification started", setpoint_reached: "Setpoint reached",
};
const PROBES: Record<string, [string, string]> = { ph: ["pH", ""], temperature: ["Temperature", "°C"], do2: ["dO2", "%"], stirrer: ["Stirrer", "rpm"] };
const PUMPS: Record<number, string> = { 22: "Pump 22", 23: "Pump 23", 24: "Pump 24", 25: "Pump 25", 26: "Pump 26", 27: "Pump 27", 28: "Addition 2", 29: "Alkali", 30: "Antifoam" };

export function describeRule(r: Rule, pumpName?: (id: number) => string): string {
  const t = r.trigger, a = r.action;
  const when = t.type === "time" ? `from ${t.start_h} h${t.every_min ? `, every ${t.every_min} min` : ""}`
    : t.type === "threshold" ? `when ${PROBES[t.probe][0]} is ${t.op} ${t.value} ${PROBES[t.probe][1]} (at most every ${t.gap_min} min)`
    : `at “${RULE_EVENTS[t.event] ?? t.event}”${t.every_min ? `, then every ${t.every_min} min` : ""}`;
  const times = t.times ? ` · ${t.times}×` : "";
  const what = a.type === "dose" ? `${pumpName ? pumpName(a.pump) : PUMPS[a.pump] ?? a.pump} on for ${a.seconds} s (max ${a.max_total_ml} mL in total)`
    : `${PROBES[a.channel][0]} setpoint → ${a.value} ${PROBES[a.channel][1]}`;
  return `${when}${times} → ${what}`;
}

export function RulesSection({ rules, onChange, freePumps, state, editable }: {
  rules: Rule[]; onChange: (r: Rule[]) => void; freePumps: LoopActuator[] | null; state?: Record<string, RuleState> | null; editable: boolean;
}) {
  const [edit, setEdit] = useState<{ i: number | null; r: Rule } | null>(null);
  const name = (id: number) => freePumps?.find((p) => p.id === id)?.name ?? PUMPS[id] ?? `Pump ${id}`;
  const blank: Rule = { name: "", enabled: true, trigger: { type: "event", event: "probably_finished" }, action: { type: "setpoint", channel: "temperature", value: 25 } };
  return (
    <>
      {rules.length === 0 && <span className="small muted">No rules. Example: at “Fermentation probably finished”, temperature setpoint → 4 °C.</span>}
      {rules.map((r, i) => {
        const st = r.id ? state?.[r.id] : undefined;
        return (
          <div key={r.id ?? i} className="rule-card">
            <span className="stack" style={{ gap: 2, minWidth: 0, flex: "1 1 auto" }}>
              <b className="small">{r.name || `Rule ${i + 1}`}{r.enabled === false && <span className="muted"> · off</span>}</b>
              <span className="xs muted">{describeRule(r, name)}</span>
              {st && <span className="xs">Ran {st.runs}×{r.action.type === "dose" ? ` · ${st.total_ml.toFixed(1)} mL` : ""}{st.done ? " · done" : ""}</span>}
            </span>
            {editable && <span className="row" style={{ gap: 2, flex: "0 0 auto" }}>
              <button className="btn text small" onClick={() => onChange(rules.map((x, k) => (k === i ? { ...x, enabled: x.enabled === false } : x)))}>{r.enabled === false ? "Turn on" : "Turn off"}</button>
              <button className="btn text small" onClick={() => setEdit({ i, r: structuredClone(r) })}>Edit</button>
              <button className="btn text small" style={{ color: "#b30020" }} onClick={() => onChange(rules.filter((_, k) => k !== i))}>Remove</button>
            </span>}
          </div>
        );
      })}
      {editable && <button className="btn outlined" style={{ alignSelf: "flex-start" }} onClick={() => setEdit({ i: null, r: structuredClone(blank) })}>
        <Icon name="plus" size={18} />New rule</button>}
      {edit && <RuleEditor initial={edit.r} freePumps={freePumps} onClose={() => setEdit(null)}
        onSave={(r) => { onChange(edit.i == null ? [...rules, r] : rules.map((x, k) => (k === edit.i ? r : x))); setEdit(null); }} />}
    </>
  );
}

function num(v: string): number | null { const x = Number(v.replace(",", ".")); return v.trim() === "" || !Number.isFinite(x) ? null : x; }

function RuleEditor({ initial, freePumps, onSave, onClose }: { initial: Rule; freePumps: LoopActuator[] | null; onSave: (r: Rule) => void; onClose: () => void }) {
  const [r, setR] = useState<Rule>(initial);
  const [err, setErr] = useState<string | null>(null);
  const t = r.trigger, a = r.action;
  const setT = (x: Partial<RuleTrigger> & { type?: RuleTrigger["type"] }) => setR({ ...r, trigger: { ...t, ...x } as RuleTrigger });
  const setA = (x: Partial<RuleAction> & { type?: RuleAction["type"] }) => setR({ ...r, action: { ...a, ...x } as RuleAction });
  const field = (label: string, value: number | null | undefined, on: (v: number | null) => void, unit = "", placeholder = "") => (
    <label className="field" style={{ flex: "1 1 120px" }}><span>{label}{unit && <span className="muted"> ({unit})</span>}</span>
      <input inputMode="decimal" defaultValue={value ?? ""} placeholder={placeholder} onChange={(e) => on(num(e.target.value))} /></label>
  );
  const pumps = (freePumps && freePumps.length ? freePumps.filter((p) => p.pump).map((p) => [p.id, p.name] as [number, string])
    : Object.entries(PUMPS).map(([k, v]) => [Number(k), v] as [number, string]));
  const save = () => {
    if (t.type === "time" && t.start_h == null) return setErr("Set when it starts (hours from t = 0).");
    if (t.type === "threshold" && (t.value == null || t.gap_min == null)) return setErr("Set the value and the minimum gap between actions.");
    if (a.type === "dose" && (!a.pump || !a.seconds || !a.max_total_ml)) return setErr("Set the pump, the seconds per pulse (1–30) and the maximum total volume.");
    if (a.type === "dose" && a.seconds > 30) return setErr("At most 30 s per pulse.");
    if (a.type === "setpoint" && a.value == null) return setErr("Set the new setpoint.");
    onSave({ ...r, name: r.name.trim() || describeRule(r).slice(0, 60) });
  };
  return (
    <SidePanel title={initial.name ? `Rule · ${initial.name}` : "New rule"} sub="Run by FM2 on the lab PC while the experiment is fermenting." onClose={onClose}>
      <label className="field"><span>Name</span><input value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="e.g. Cool down at the end" /></label>

      <span className="xs muted">When</span>
      <div className="segmented" role="radiogroup" style={{ height: 38 }}>
        {(["event", "time", "threshold"] as const).map((k) => (
          <button key={k} role="radio" aria-checked={t.type === k} className={t.type === k ? "on" : ""} style={{ flex: "1 1 0" }}
            onClick={() => setR({ ...r, trigger: k === "time" ? { type: "time", start_h: 1 } : k === "threshold" ? { type: "threshold", probe: "ph", op: "above", value: 6.8, gap_min: 10 } : { type: "event", event: "probably_finished" } })}>
            {k === "event" ? "On an event" : k === "time" ? "At a time" : "Probe threshold"}</button>))}
      </div>
      {t.type === "event" && (<>
        <label className="field"><span>Event</span>
          <select value={t.event} onChange={(e) => setT({ event: e.target.value })}>
            {Object.entries(RULE_EVENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <div className="row" style={{ gap: 8 }}>{field("Then repeat every", t.every_min, (v) => setT({ every_min: v }), "min", "once")}{field("At most", t.times, (v) => setT({ times: v }), "times", "no limit")}</div>
      </>)}
      {t.type === "time" && (
        <div className="row" style={{ gap: 8 }}>{field("From", t.start_h, (v) => setT({ start_h: v ?? 0 }), "h after t = 0")}{field("Repeat every", t.every_min, (v) => setT({ every_min: v }), "min", "once")}{field("At most", t.times, (v) => setT({ times: v }), "times", "no limit")}</div>)}
      {t.type === "threshold" && (<>
        <div className="row" style={{ gap: 8 }}>
          <label className="field" style={{ flex: "1 1 120px" }}><span>Probe</span>
            <select value={t.probe} onChange={(e) => setT({ probe: e.target.value as "ph" })}>
              {Object.entries(PROBES).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
          <label className="field" style={{ flex: "1 1 100px" }}><span>Is</span>
            <select value={t.op} onChange={(e) => setT({ op: e.target.value as "above" })}><option value="above">above</option><option value="below">below</option></select></label>
          {field("Value", t.value, (v) => setT({ value: v ?? 0 }), PROBES[t.probe][1])}
        </div>
        <div className="row" style={{ gap: 8 }}>{field("At most every", t.gap_min, (v) => setT({ gap_min: v ?? 10 }), "min")}{field("At most", t.times, (v) => setT({ times: v }), "times", "no limit")}</div>
      </>)}

      <span className="xs muted">Then</span>
      <div className="segmented" role="radiogroup" style={{ height: 38 }}>
        {(["setpoint", "dose"] as const).map((k) => (
          <button key={k} role="radio" aria-checked={a.type === k} className={a.type === k ? "on" : ""} style={{ flex: "1 1 0" }}
            onClick={() => setR({ ...r, action: k === "dose" ? { type: "dose", pump: pumps[0]?.[0] ?? 28, seconds: 5, max_total_ml: 20 } : { type: "setpoint", channel: "temperature", value: 25 } })}>
            {k === "setpoint" ? "Change a setpoint" : "Pump pulse"}</button>))}
      </div>
      {a.type === "setpoint" && (<>
        <div className="row" style={{ gap: 8 }}>
          <label className="field" style={{ flex: "1 1 140px" }}><span>Setpoint</span>
            <select value={a.channel} onChange={(e) => setA({ channel: e.target.value as "temperature" })}>
              {Object.entries(PROBES).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
          {field("New value", a.value, (v) => setA({ value: v ?? 0 }), PROBES[a.channel][1])}
        </div>
        <span className="xs muted">Applied only within the process limits set on the controller at that moment; otherwise FM2 sends a notification and does not change it.</span>
      </>)}
      {a.type === "dose" && (<>
        <div className="row" style={{ gap: 8 }}>
          <label className="field" style={{ flex: "1 1 140px" }}><span>Pump</span>
            <select value={a.pump} onChange={(e) => setA({ pump: Number(e.target.value) })}>
              {pumps.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
          {field("Pulse", a.seconds, (v) => setA({ seconds: v ?? 0 }), "s, max 30")}
          {field("Max in total", a.max_total_ml, (v) => setA({ max_total_ml: v ?? 0 }), "mL")}
        </div>
        <span className="xs muted">{freePumps ? "Only pumps not used by a loop of the controller are listed." : "Controller not reachable: check that the pump is not used by a loop."} The volume of each pulse is read from the pump's dose counter.</span>
        <div className="banner warn small"><Icon name="warn" color="#8a5a00" size={18} />
          <span>FM2 switches the pump on and off: the controller does not stop it by itself. If the lab PC freezes or loses the bioreactors' network during a pulse,
            the pump keeps running until it is stopped on the controller's display. Keep pulses short and set a maximum volume; FM2 alerts you if it cannot switch a pump off.</span></div>
      </>)}
      {err && <div className="banner alert small">{err}</div>}
      <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
        <button className="btn text" onClick={onClose}>Cancel</button>
        <button className="btn filled" onClick={save}>Save rule</button>
      </div>
    </SidePanel>
  );
}
