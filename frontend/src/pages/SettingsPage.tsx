/** Settings (approved mockup "M3Settings"): bioreactors, remote access, notifications, data and backup, credits. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { api, type AppSettings, type BackupStatus, type Bioreactor } from "../api";
import { usePolling } from "../hooks";
import { DataValue, Icon } from "../components/ui";
import { initials, useUser } from "../components/UserGate";
import { AppQr } from "../components/AppQr";
import { CHANGELOG } from "../changelog";
import { THIRD_PARTY } from "../thirdParty";
import { getTheme, setTheme, type Theme } from "../theme";
import { SidePanel } from "../components/SidePanels";
import { Markdown } from "../components/Markdown";

// Order (13 Nov 2026): loop control right after the bioreactors; notifications and remote access together
// (both are about reaching the lab from outside); appearance last before the credits.

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? "on" : ""}`} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

/** A settings section: closed by default, opens on tap; #id in the address opens it (links from elsewhere). */
function Section({ id, title, sub, children }: { id: string; title: string; sub?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(() => window.location.hash === `#${id}`);
  useEffect(() => {
    const f = () => { if (window.location.hash === `#${id}`) { setOpen(true); document.getElementById(id)?.scrollIntoView({ block: "start" }); } };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, [id]);
  return (
    <section id={id} className={`card set-sec ${open ? "open" : ""}`} aria-labelledby={`h-${id}`} style={{ scrollMarginTop: 16 }}>
      <button className="set-sec-head" aria-expanded={open} aria-controls={`b-${id}`} onClick={() => setOpen(!open)}>
        <span className="stack" style={{ gap: 2, minWidth: 0 }}>
          <h2 id={`h-${id}`}>{title}</h2>
          {sub && open && <span className="small muted">{sub}</span>}
        </span>
        <span className="set-chev"><Icon name="chevron" size={20} /></span>
      </button>
      {open && <div className="stack set-sec-body" id={`b-${id}`} style={{ gap: 16 }}>{children}</div>}
    </section>
  );
}

/** Edit a copy of one settings section; Save sends it, the server validates. */
function useSection<K extends keyof AppSettings>(all: AppSettings | undefined, key: K, refresh: () => void) {
  const [v, setV] = useState<AppSettings[K] | null>(null);
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [ver, setVer] = useState(0);          // bumps on save/discard so number inputs re-read their value
  useEffect(() => { if (all && !dirty) setV(structuredClone(all[key])); }, [all, key, dirty]);
  const edit = (f: (x: AppSettings[K]) => void) => { if (!v) return; const c = structuredClone(v); f(c); setV(c); setDirty(true); setMsg(null); };
  const save = async () => {
    if (!v) return;
    try { await api.putSettings(key, v); setDirty(false); setVer((x) => x + 1); setMsg({ kind: "good", text: "Saved — applied immediately." }); refresh(); }
    catch (x) { setMsg({ kind: "alert", text: (x as Error).message }); }
  };
  const footer = (
    <div className="row" style={{ gap: 12, alignItems: "center" }}>
      <button className="btn filled" disabled={!dirty} onClick={save}>Save</button>
      {dirty && <button className="btn text" onClick={() => { setDirty(false); setMsg(null); setVer((x) => x + 1); }}>Discard changes</button>}
      {msg && <span className={`banner ${msg.kind} small`} role="status" style={{ padding: "6px 12px" }}>{msg.text}</span>}
    </div>
  );
  return { v, edit, footer, ver, dirty };
}

const DEFAULT_LOOPS = ["ph", "temperature", "stirrer"];
const LOOP_ROWS: [string, string, string][] = [
  ["ph", "pH", "base / acid pumps"], ["temperature", "Temperature", "heating, cooling"], ["stirrer", "Stirrer", "motor"],
  ["do2", "dO2", "actuators as assigned on the controller (gases, stirrer in cascade)"], ["level", "Level / antifoam", "antifoam pump"],
];

const NUM = { style: { fontFamily: "var(--font-mono)", width: 96 }, inputMode: "decimal" as const };
const num = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".")));

function TelegramChatFinder({ token, onPick, onClose }: { token: string; onPick: (id: string) => void; onClose: () => void }) {
  const [chats, setChats] = useState<{ id: string; name: string; type: string }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const look = async () => {
    setErr(null); setChats(null);
    try { setChats((await api.telegramChats(token)).chats); } catch (x) { setErr((x as Error).message); }
  };
  useEffect(() => { void look(); }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="note" style={{ flex: "1 1 100%", flexDirection: "column", gap: 8 }}>
      <span><b>Find your chat id.</b> On your phone, open the chat with your bot and send it any message (e.g. “hi”), then press Look again.</span>
      {err && <span className="small" style={{ color: "var(--alert-text)" }}>{err}</span>}
      {chats && chats.length === 0 && <span className="small muted">No messages yet: write to the bot and look again.</span>}
      {chats && chats.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          {chats.map((c) => (
            <button key={c.id} type="button" className="btn outlined" style={{ justifyContent: "space-between" }} onClick={() => onPick(c.id)}>
              <span>{c.name} <span className="muted small">· {c.type}</span></span><span className="mono">{c.id}</span>
            </button>
          ))}
        </div>
      )}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="btn text" onClick={look}>Look again</button>
        <button type="button" className="btn text" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function AppearancePicker() {
  const [t, setT] = useState<Theme>(getTheme());
  const opts: { k: Theme; label: string; help: string }[] = [
    { k: "light", label: "Light", help: "Light page and cards" },
    { k: "cream", label: "Cream", help: "Warm cream page, white cards" },
    { k: "sky", label: "Sky", help: "Pale blue page, white cards" },
    { k: "dim", label: "Dim", help: "Dark teal page, white cards and charts" },
    { k: "dark", label: "Dark", help: "Dark page and cards; charts on light panels" },
  ];
  return (
    <div className="theme-grid" role="radiogroup" aria-label="Appearance">
      {opts.map((o) => (
        <label key={o.k} className={`choice ${t === o.k ? "on" : ""}`}>
          <input type="radio" name="theme" checked={t === o.k} onChange={() => { setT(o.k); setTheme(o.k); }} />
          <span className={`theme-swatch ${o.k}`} aria-hidden="true"><span /></span>
          <span className="stack" style={{ gap: 2 }}><b>{o.label}</b><span className="xs muted">{o.help}</span></span>
        </label>
      ))}
    </div>
  );
}

function UsersSection() {
  const ctx = useUser();
  const list = usePolling(() => api.users(true), 600000);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [name, setName] = useState("");
  if (!ctx) return null;
  const me = ctx.user;
  const run = async (f: () => Promise<string | void>) => {
    setMsg(null);
    try { const t = await f(); if (t) setMsg({ kind: "good", text: t }); list.refresh(); }
    catch (x) { setMsg({ kind: "alert", text: (x as Error).message }); }
  };
  return (
    <Section id="users" title="Users"
      sub={<>Who is using the software: the signed-in user signs experiments, measurements and commands. Levels: <b>Administrator</b> (everything,
        including bioreactors, loops, notifications, remote access and users' levels), <b>Operator</b> (plans, runs and commands experiments),
        <b>Observer</b> (monitoring only). Administrators and operators need a PIN; Guest and users without a PIN are observers.</>}>
      {!ctx.adminsExist && (
        <div className="banner warn small" role="note"><Icon name="warn" size={18} color="#8a5a00" />
          <span><b>No administrator yet: levels are not active</b> and everyone can do everything, as before.
            {ctx.clientLocal ? " Make yourself the first administrator below (you need a PIN)." : " The first administrator is set on the lab PC."}</span></div>
      )}
      <div className="row" style={{ gap: 12, alignItems: "center" }}>
        <span className="avatar">{initials(me.name)}</span>
        <span>Signed in as <b>{me.name}</b> on this device{me.has_pin ? " (with PIN)" : ""}.</span>
        <button className="btn outlined" onClick={ctx.switchUser}>Switch user</button>
      </div>
      {!me.guest && (
        <div className="row" style={{ gap: 8, alignItems: "flex-end" }}>
          <label className="field" style={{ width: 200 }}>{me.has_pin ? "New PIN" : "Set a PIN"} (4–8 digits)
            <input className="mono" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} /></label>
          <button className="btn tonal" disabled={pin.length < 4} onClick={() => run(async () => {
            const r = await api.updateUser(me.id, { pin }); ctx.setUser(r.user, r.token); setPin("");
            return "PIN saved. Other devices signed in as you must sign in again.";
          })}>Save PIN</button>
          {me.has_pin && <button className="btn text" onClick={() => run(async () => {
            const r = await api.updateUser(me.id, { pin: "" }); ctx.setUser(r.user, r.token); return "PIN removed.";
          })}>Remove PIN</button>}
        </div>
      )}
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>User</th><th>PIN</th><th>Level</th><th>Status</th><th /></tr></thead>
          <tbody>{(list.data ?? []).map((u) => (
            <tr key={u.id}>
              <td>{u.name}{u.id === me.id && <span className="muted"> (you)</span>}</td>
              <td>{u.guest ? "—" : u.has_pin ? "yes" : "no"}</td>
              <td>{u.guest ? "Observer" : ctx.adminsExist && ctx.role === "admin" && u.id !== me.id ? (
                <select value={u.role ?? "operator"} style={{ height: 32, width: "auto" }} aria-label={`Level of ${u.name}`}
                  onChange={(e) => run(async () => { await api.setRole(u.id, e.target.value); return `${u.name}: level changed.`; })}>
                  <option value="admin">Administrator</option><option value="operator">Operator</option><option value="observer">Observer</option>
                </select>
              ) : <>{({ admin: "Administrator", operator: "Operator", observer: "Observer" } as Record<string, string>)[u.role ?? "operator"]}
                  {u.effective_role && u.effective_role !== u.role && ctx.adminsExist && <span className="xs muted"> · acts as {u.effective_role} (no PIN)</span>}</>}
                {!ctx.adminsExist && ctx.clientLocal && u.id === me.id && !u.guest && (
                  <button className="btn text small" disabled={!u.has_pin} title={u.has_pin ? "" : "Set a PIN first"}
                    onClick={() => run(async () => { await api.firstAdmin(u.id); ctx.refresh(); return "You are the first administrator: levels are now active."; })}>
                    Make me administrator</button>)}
              </td>
              <td>{u.archived ? "archived" : "active"}</td>
              <td className="num">{!u.guest && (!u.has_pin || u.id === me.id) && u.id !== me.id && (
                <button className="btn text" onClick={() => run(async () => { await api.updateUser(u.id, { archived: !u.archived }); })}>
                  {u.archived ? "Restore" : "Archive"}</button>)}
                {!u.guest && u.id !== me.id && ctx.adminsExist && ctx.role === "admin" && (
                  <button className="btn text" style={{ color: "#b30020" }} onClick={() => run(async () => {
                    if (!window.confirm(`Delete ${u.name}? This cannot be undone. Experiments, profiles and other records they wrote stay, with the author shown as "deleted by admin".`)) return;
                    const r = await api.deleteUser(u.id);
                    return `${u.name} deleted${r.records ? `: ${r.records} record${r.records === 1 ? "" : "s"} now show "deleted by admin"` : ""}.`;
                  })}>Delete</button>)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="row" style={{ gap: 8, flexWrap: "nowrap", maxWidth: 520 }}>
        <label className="field" style={{ flex: "1 1 auto" }}><span className="sr-only">New user</span>
          <input value={name} placeholder="Add a user (name)" onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
        <button className="btn tonal" disabled={!name.trim()} onClick={() => run(async () => {
          await api.createUser(name.trim()); setName(""); return "User added: they can set their own PIN after signing in.";
        })}>Add</button>
      </div>
      <span className="xs muted">Forgotten PIN: on the lab PC (admin PowerShell) run
        <span className="mono"> .venv\Scripts\python -m fm2.users reset-pin "Name" --data-dir C:\ProgramData\FermentationManager\data</span></span>
      {msg && <div className={`banner ${msg.kind} small`} role="status">{msg.text}</div>}
    </Section>
  );
}

/** Read-only text with a Copy button; falls back to selecting the text where the clipboard API is unavailable (plain http). */
function CopyBlock({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState<"copied" | "select" | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone("copied");
    } catch {
      ref.current?.select();
      setDone("select");
    }
    setTimeout(() => setDone(null), 2500);
  }
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="row between">
        <span className="small muted">{label}</span>
        <button className="btn outlined" style={{ height: 32, padding: "0 14px" }} onClick={copy}>
          {done === "copied" ? "Copied" : done === "select" ? "Selected: press Ctrl+C" : "Copy"}
        </button>
      </div>
      <textarea ref={ref} readOnly value={text} rows={Math.min(8, text.split("\n").length + 1)} className="mono small"
        style={{ width: "100%", resize: "vertical", padding: 10, borderRadius: 8, border: "1px solid var(--outline-variant)", background: "var(--surface)", color: "var(--ink)" }}
        onFocus={(e) => e.currentTarget.select()} aria-label={label} />
    </div>
  );
}

export function SettingsPage() {
  const all = usePolling(api.settings, 600000);
  const sys = usePolling(api.system, 15000);
  const backup = usePolling(api.backupStatus, 15000);

  const remote = useSection(all.data, "remote", all.refresh);
  const alerts = useSection(all.data, "alerts", all.refresh);
  const notif = useSection(all.data, "notifications", all.refresh);
  const bk = useSection(all.data, "backup", all.refresh);
  const lc = useSection(all.data, "loops", all.refresh);
  const [testMsg, setTestMsg] = useState<{ kind: string; text: string } | null>(null);
  const [bkMsg, setBkMsg] = useState<{ kind: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const loaded = !!all.data;
  const hash = useLocation().hash;
  useEffect(() => {   // "New → Medium/Buffer" links to #lists: scroll there once the page is rendered
    if (loaded && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loaded, hash]);

  const [finding, setFinding] = useState(false);
  if (all.error) return <div className="banner alert">Settings not available: {all.error}</div>;
  if (!all.data || !remote.v || !alerts.v || !notif.v || !bk.v || !lc.v) return <div className="muted">Loading…</div>;
  const r = remote.v, a = alerts.v, n = notif.v, b = bk.v;
  const local = sys.data?.client_local ?? false;
  const st: BackupStatus | undefined = backup.data;

  const CAPS: [string, string][] = [["read_values", "Read values"], ["read_limits", "Read process limits"],
    ["write_setpoints", "Write setpoints"], ["write_limits", "Write process limits"], ["write_ph_control", "Load pH and temperature control (planning)"]];
  const RULES: { k: string; t: string; d: string }[] = [
    { k: "limits", t: "Outside process limits", d: `At Start if already outside; during the run after ${a.out_of_limits_after_min} min outside. Once per excursion, re-armed after ${a.rearm_min} min back within limits` },
    { k: "setpoint_ph", t: "Setpoint reached — pH", d: `Within ±${a.ph_tolerance} for ${a.hold_min} min, once per setpoint` },
    { k: "setpoint_t", t: "Setpoint reached — temperature", d: `Within ±${a.temp_tolerance} °C for ${a.hold_min} min, once per setpoint` },
    { k: "silent", t: "Controller not responding", d: `No reading for ${a.silent_after_min} min, and when readings resume` },
    { k: "external", t: "Setpoint changed on the controller", d: "A change not made from this software" },
    { k: "loops", t: "Control loop switched at the controller", d: "A loop of a channel in use switched off (alert) or on, not by this software" },
    { k: "finished", t: "Fermentation probably finished", d: `Base rate below ${a.finished_fraction_pct} % of its peak for ${a.finished_hold_min} min` },
    { k: "phases", t: "Growth phases detected", d: `Acidification (pH ${a.acid_drop_ph ?? 0.25} below the start), exponential phase (base rate rising ×${a.exp_rise_ratio ?? 1.3} in 30 min, above ${a.exp_min_rate_ml_h ?? 0.5} mL/h) and its end (rate ${a.exp_end_drop_pct ?? 20} % below the peak for 20 min)` },
    { k: "rules", t: "Rules", d: "A rule acted (dose, setpoint), was refused (e.g. setpoint outside the process limits) or failed" },
  ];
  const ALERT_FIELDS: { k: keyof typeof a; label: string; unit: string }[] = [
    { k: "out_of_limits_after_min", label: "Out of limits for", unit: "min" },
    { k: "rearm_min", label: "Re-arm after back inside for", unit: "min" },
    { k: "ph_tolerance", label: "pH setpoint tolerance", unit: "±pH" },
    { k: "temp_tolerance", label: "T setpoint tolerance", unit: "±°C" },
    { k: "hold_min", label: "Within tolerance for", unit: "min" },
    { k: "silent_after_min", label: "Controller silent after", unit: "min" },
    { k: "finished_fraction_pct", label: "Finished: base rate below", unit: "% of peak" },
    { k: "finished_hold_min", label: "Finished: for", unit: "min" },
    { k: "acid_drop_ph", label: "Acidification: pH below the start by", unit: "pH" },
    { k: "exp_rise_ratio", label: "Exponential: rate rising by", unit: "× in 30 min" },
    { k: "exp_min_rate_ml_h", label: "Exponential: rate at least", unit: "mL/h" },
    { k: "exp_end_drop_pct", label: "End of exponential: rate below peak by", unit: "%" },
  ];

  return (
    <>
      <h1 className="display">Settings</h1>
      <div className="row" style={{ gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div className="stack settings-list" style={{ flex: "1 1 640px", minWidth: 0, maxWidth: 920, gap: 10 }}>

          <UsersSection />

          <BioreactorsSection sampling={sys.data?.sampling_interval_s} />

          <Section id="loops" title="Loop control" sub="Which control loops can be started and stopped from this software (Start / Stop selected loops on the fermentation page).">
            {!local && <div className="banner warn small" role="note"><Icon name="warn" size={18} /><span>Read only from this device: this section can be changed only on the lab PC.</span></div>}
            <fieldset className="plain" disabled={!local}>
              <div className="row between" style={{ flexWrap: "nowrap", gap: 16 }}>
                <span className="stack" style={{ gap: 0 }}>Allow starting and stopping loops from remote devices
                  <span className="xs muted">Off: only from the lab PC. Setpoint changes have their own switch (Remote access)</span></span>
                <Switch on={lc.v.allow_remote} label="Allow remote loop switching" onChange={(v) => lc.edit((x) => { x.allow_remote = v; })} />
              </div>
              <div className="table-wrap">
                <table className="data" style={{ minWidth: 520 }}>
                  <thead><tr><th>Loop</th>{(sys.data?.reactors ?? []).map((x) => <th key={x.reactor_id} style={{ textAlign: "center" }}>{x.reactor_id}</th>)}</tr></thead>
                  <tbody>
                    {LOOP_ROWS.map(([k, label, note]) => (
                      <tr key={k}>
                        <td>{label}<br /><span className="xs muted">{note}</span></td>
                        {(sys.data?.reactors ?? []).map((x) => {
                          const cur = lc.v!.allowed[x.reactor_id] ?? DEFAULT_LOOPS;
                          return (
                            <td key={x.reactor_id} style={{ textAlign: "center" }}>
                              <input type="checkbox" aria-label={`${label} on ${x.reactor_id}`} checked={cur.includes(k)}
                                onChange={() => lc.edit((y) => { y.allowed[x.reactor_id] = cur.includes(k) ? cur.filter((z) => z !== k) : [...cur, k]; })} />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <span className="xs muted">Loops not enabled here are shown but cannot be switched from this software. Actuator assignments, cascades and
                calibration are set on the controller's display. Starting a loop also starts the loops it drives in cascade (e.g. dO2 → stirrer):
                that is allowed only if they are enabled too.</span>
              {local && lc.footer}
            </fieldset>
          </Section>

          <Section id="alerts" title="Notifications" sub="Every event is always stored and shown in the app; here you choose which ones are also sent to your phone or computer.">
            <PushThisDevice />
            <div className="stack" style={{ gap: 6 }}>
              <span className="xs muted" id="ch-label">Channel</span>
              <div className="segmented" role="radiogroup" aria-labelledby="ch-label" style={{ height: 40, maxWidth: 560 }}>
                {([["none", "Off"], ["ntfy", "ntfy"], ["telegram", "Telegram"]] as const).map(([k, label]) => (
                  <button key={k} role="radio" aria-checked={n.channel === k} className={n.channel === k ? "on" : ""} style={{ flex: "1 1 0" }}
                    onClick={() => notif.edit((x) => { x.channel = k; })}>{label}</button>
                ))}
              </div>
            </div>
            {n.channel === "ntfy" && (
              <div className="row" style={{ gap: 12 }}>
                <label className="field" style={{ flex: "2 1 220px" }}>Server<input value={n.ntfy_server} onChange={(e) => notif.edit((x) => { x.ntfy_server = e.target.value; })} /></label>
                <label className="field" style={{ flex: "2 1 220px" }}>Topic (hard to guess)<input className="mono" value={n.ntfy_topic} placeholder="e.g. fm2-lab-7q3k9" onChange={(e) => notif.edit((x) => { x.ntfy_topic = e.target.value; })} /></label>
                <label className="field" style={{ flex: "1 1 160px" }}>Access token (optional)<input type="password" value={n.ntfy_token} onChange={(e) => notif.edit((x) => { x.ntfy_token = e.target.value; })} /></label>
                <span className="xs muted" style={{ flexBasis: "100%" }}>Install the ntfy app on the phone and subscribe to the same topic. On the public server anyone who knows the topic can read it: use a long random name.</span>
              </div>
            )}
            {n.channel === "telegram" && (
              <div className="row" style={{ gap: 12 }}>
                <label className="field" style={{ flex: "2 1 260px" }}>Token of your bot (from @BotFather)<input type="password" value={n.telegram_token} placeholder="123456789:AAH…" onChange={(e) => notif.edit((x) => { x.telegram_token = e.target.value; })} /></label>
                <label className="field" style={{ flex: "1 1 200px" }}>Your chat id (your Telegram account, not the bot)
                  <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                    <input className="mono" value={n.telegram_chat_id} placeholder="e.g. 987654321" onChange={(e) => notif.edit((x) => { x.telegram_chat_id = e.target.value; })} />
                    <button type="button" className="btn tonal" style={{ whiteSpace: "nowrap" }} onClick={() => setFinding(true)}>Find it</button>
                  </span></label>
                {finding && <TelegramChatFinder token={n.telegram_token} onPick={(id) => { notif.edit((x) => { x.telegram_chat_id = id; }); setFinding(false); }}
                  onClose={() => setFinding(false)} />}
                <span className="xs muted" style={{ flexBasis: "100%" }}>1) Create a bot with @BotFather and paste its token. 2) Send your bot any message, then press “Find it” to fill in your own chat id. The token is stored on this PC and never shown again.</span>
              </div>
            )}
            <div className="stack" style={{ gap: 0 }}>
              {RULES.map((x) => (
                <div key={x.k} className="row between" style={{ flexWrap: "nowrap", gap: 16, minHeight: 64, borderBottom: "1px solid var(--divider)" }}>
                  <span className="stack" style={{ gap: 0 }}>{x.t}<span className="xs muted">{x.d}</span></span>
                  <Switch on={n.rules[x.k] ?? true} label={x.t} onChange={(v) => notif.edit((y) => { y.rules[x.k] = v; })} />
                </div>
              ))}
            </div>
            <div className="row" style={{ gap: 12, alignItems: "center" }}>
              {notif.footer}
              <button className="btn outlined" disabled={n.channel === "none"} onClick={async () => {
                setTestMsg(null);
                if (notif.dirty) { setTestMsg({ kind: "warn", text: "Save the changes first: the test uses the saved settings." }); return; }
                try { await api.testNotification(); setTestMsg({ kind: "good", text: "Test sent: check the phone." }); }
                catch (x) { setTestMsg({ kind: "alert", text: (x as Error).message }); }
              }}>Send test notification</button>
              {testMsg && <span className={`banner ${testMsg.kind} small`} style={{ padding: "6px 12px" }}>{testMsg.text}</span>}
            </div>
            <details>
              <summary className="small" style={{ cursor: "pointer", color: "#003366", fontWeight: 500 }}>Alert timing and tolerances</summary>
              <div className="row" style={{ gap: 12, marginTop: 12 }}>
                {ALERT_FIELDS.map((f) => (
                  <label key={f.k} className="field" style={{ flex: "1 1 200px" }}>{f.label} ({f.unit})
                    <input {...NUM} style={{ ...NUM.style, width: "100%" }} defaultValue={a[f.k]} key={`${f.k}-${alerts.ver}`}
                      onChange={(e) => alerts.edit((x) => { (x as Record<string, number>)[f.k] = num(e.target.value); })} />
                  </label>
                ))}
              </div>
              <div style={{ marginTop: 12 }}>{alerts.footer}</div>
            </details>
          </Section>

          <Section id="remote" title="Remote access" sub="Through the private network (Tailscale): nothing is exposed to the public internet.">
            <AppQr saved={r.app_url || undefined} canSave={local}
              onSave={(u) => { remote.edit((x) => { x.app_url = u; }); }} />
            {!local && <div className="banner warn small" role="note"><Icon name="warn" size={18} /><span>Read only from this device: this section can be changed only on the lab PC.</span></div>}
            <fieldset className="plain" disabled={!local}>
            <div className="row between" style={{ flexWrap: "nowrap", gap: 16 }}>
              <span className="stack" style={{ gap: 0 }}>Allow setpoint and limit changes from remote devices
                <span className="xs muted">Always with confirmation, read-back from the controller and a log entry</span></span>
              <Switch on={r.allow_remote_setpoints} label="Allow remote changes" onChange={(v) => remote.edit((x) => { x.allow_remote_setpoints = v; })} />
            </div>
            <div className="table-wrap">
              <table className="data" style={{ minWidth: 460 }}>
                <caption className="small muted" style={{ textAlign: "left", paddingBottom: 6 }}>Allowed range for setpoint changes from this software (local and remote)</caption>
                <thead><tr><th>Parameter</th><th>Min</th><th>Max</th><th>Max step per change</th></tr></thead>
                <tbody>
                  {([["ph", "pH"], ["temperature", "Temperature (°C)"], ["stirrer", "Stirrer (rpm)"]] as const).map(([k, label]) => (
                    <tr key={k}>
                      <td>{label}</td>
                      {(["min", "max", "max_step"] as const).map((f) => (
                        <td key={f}><input className="cell-input" {...NUM} aria-label={`${label} ${f}`} defaultValue={r.ranges[k][f]}
                          key={`${k}-${f}-${remote.ver}`}
                          onChange={(e) => remote.edit((x) => { x.ranges[k][f] = num(e.target.value); })} /></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <span className="xs muted">The controller's own sensor ranges always apply on top.</span>
            {local && remote.footer}
            </fieldset>
          </Section>

          <Section id="backup" title="Data and backup">
            <div className="dv-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
              <DataValue value={st?.last_ok ? new Date(st.last_ok).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }) : "—"}
                label={st?.last_error ? "Last backup · FAILED" : st?.last_ok
                  ? `Last backup · OK · ${new Date(st.last_ok).toLocaleDateString([], { day: "numeric", month: "short" })}` : "No backup yet"}
                color={st?.last_error ? "#b30020" : "#1f7a63"} />
              <DataValue value={st?.db_bytes != null ? (st.db_bytes / 1e6).toFixed(1) : "—"} unit="MB" label="Local database" />
              <DataValue value={String(sys.data?.experiments ?? "—")} label="Experiments stored" />
              <DataValue value={String(st?.backups_present ?? 0)} label="Backups in the destination" />
            </div>
            {st?.last_error && <div className="banner alert" role="alert"><Icon name="warn" color="#b30020" size={20} /><span>{st.last_error}</span></div>}
            {!local && <div className="banner warn small" role="note"><Icon name="warn" size={18} /><span>Read only from this device: this section can be changed only on the lab PC.</span></div>}
            <fieldset className="plain" disabled={!local}>
            <div className="row" style={{ gap: 12 }}>
              <label className="field" style={{ flex: "2 1 260px" }}>Local data folder<input className="mono" value={sys.data?.data_dir ?? ""} readOnly /></label>
              <label className="field" style={{ flex: "2 1 260px" }}>Backup destination (folder on this PC or network share)
                <input className="mono" value={b.destination} placeholder="not chosen yet" onChange={(e) => bk.edit((x) => { x.destination = e.target.value; })} />
              </label>
            </div>
            <div className="stack" style={{ gap: 0 }}>
              {[
                { t: "Automatic backup", c: <Switch on={b.enabled} label="Automatic backup" onChange={(v) => bk.edit((x) => { x.enabled = v; })} /> },
                { t: "Frequency", c: <select value={b.every_h} aria-label="Backup frequency" onChange={(e) => bk.edit((x) => { x.every_h = Number(e.target.value); })}
                  style={{ height: 40, padding: "0 8px", border: "1px solid #74777f", borderRadius: 4 }}>
                  <option value={1}>Every hour</option><option value={6}>Every 6 hours</option><option value={24}>Daily</option></select> },
                { t: "Keep the newest", c: <span className="row" style={{ gap: 6 }}><input {...NUM} aria-label="Backups to keep" defaultValue={b.keep} key={`keep-${bk.ver}`}
                  onChange={(e) => bk.edit((x) => { x.keep = num(e.target.value); })} /> backups</span> },
                { t: "Also back up at each “End of production”", c: <Switch on={b.on_end_of_production} label="Back up at end of production" onChange={(v) => bk.edit((x) => { x.on_end_of_production = v; })} /> },
                { t: "Include a CSV export per experiment", c: <Switch on={b.csv_per_experiment} label="Include CSV export" onChange={(v) => bk.edit((x) => { x.csv_per_experiment = v; })} /> },
              ].map((x) => (
                <div key={x.t} className="row between" style={{ minHeight: 52, borderBottom: "1px solid var(--divider)", flexWrap: "nowrap" }}><span>{x.t}</span>{x.c}</div>
              ))}
            </div>
            <div className="stack" style={{ gap: 8, marginTop: 8 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 500 }}>Experiment copies</h3>
              <span className="small muted">A copy of one experiment (controller data, manual variables, parameters, metadata) written by this PC,
                e.g. on a USB stick. File name: date_time_code_name, e.g. <span className="mono">2026-11-10_1432_FM-031_Riboflavin pH 6.xlsx</span>.</span>
              <div className="row" style={{ gap: 12 }}>
                <label className="field" style={{ flex: "2 1 260px" }}>Archive folder
                  <input className="mono" value={b.archive_destination} placeholder="e.g. E:\FM2-archive" onChange={(e) => bk.edit((x) => { x.archive_destination = e.target.value; })} /></label>
                <label className="field" style={{ flex: "1 1 160px" }}>Format
                  <select value={b.archive_format} onChange={(e) => bk.edit((x) => { x.archive_format = e.target.value as "xlsx"; })}>
                    <option value="xlsx">XLSX (one sheet per block)</option><option value="zip">CSV (zip)</option></select></label>
              </div>
              <div className="row between" style={{ minHeight: 52, flexWrap: "nowrap" }}>
                <span>Offer a copy at “End of experiment” (ticked by default)</span>
                <Switch on={b.archive_on_end} label="Copy at end of experiment" onChange={(v) => bk.edit((x) => { x.archive_on_end = v; })} />
              </div>
            </div>
            <div className="row" style={{ gap: 12, alignItems: "center" }}>
              {bk.footer}
              <button className="btn outlined" disabled={busy || !all.data.backup.destination} onClick={async () => {
                setBusy(true); setBkMsg(null);
                try { const r2 = await api.backupRun(); setBkMsg({ kind: "good", text: `Written: ${r2.file}` }); backup.refresh(); }
                catch (x) { setBkMsg({ kind: "alert", text: (x as Error).message }); backup.refresh(); }
                finally { setBusy(false); }
              }}>{busy ? "Backing up…" : "Back up now"}</button>
              {bkMsg && <span className={`banner ${bkMsg.kind} small`} style={{ padding: "6px 12px" }}>{bkMsg.text}</span>}
            </div>
            </fieldset>
            <span className="xs muted">Backups are consistent copies made while recording continues. Do not point the destination at the live data folder, and never open the live database from a synced folder.
              Restore from a backup is done with the service stopped (procedure in the docs).</span>
          </Section>

          <Section id="updates" title="Updates" sub="FM2 checks GitHub for new releases. Nothing is installed until an administrator presses Update now.">
            <UpdatesSection />
          </Section>

          <Section id="appearance" title="Appearance" sub="Saved on this device only: each phone or PC keeps its own choice.">
            <AppearancePicker />
          </Section>

          <Section id="manual" title="Manual" sub="User manual of Fermentation Manager 2, in Italian and English.">
            <ManualView />
          </Section>

          <Section id="cite" title="How to cite"
            sub="FM2 is free software developed for research. If you used it to record or analyse data that appear in a publication, please cite it.">
            {sys.data?.citation ? (
              <>
                <CopyBlock label="Reference" text={sys.data.citation.reference} />
                <CopyBlock label="BibTeX" text={sys.data.citation.bibtex} />
                <span className="xs muted">
                  {sys.data.citation.version_doi
                    ? <>The DOI above identifies version {sys.data.citation.version}: cite the version you used. </>
                    : sys.data.citation.doi
                      ? <>This version has no DOI of its own yet: the reference uses the concept DOI, which resolves to the latest archived release. </>
                      : <>A DOI will be added once the first release is archived; until then the reference points to the source code.</>}
                  {sys.data.citation.concept_doi && <>All versions: <a className="mono" href={`https://doi.org/${sys.data.citation.concept_doi}`} target="_blank" rel="noreferrer">{sys.data.citation.concept_doi}</a>.</>}
                </span>
              </>
            ) : <span className="muted small">Loading…</span>}
          </Section>

          <Section id="analysis-code" title="Analysis code"
            sub="The scripts that compute every result shown in Analysis, as installed on this PC. Open one to read it; the link points to the same file in the archived release.">
            <AnalysisCode />
          </Section>

          <Section id="credits" title="Credits and license">
            <div className="stack" style={{ gap: 0 }}>
              {[
                ["Version", <span className="mono">{sys.data?.version ?? "—"}
                  {sys.data?.commit && <span className="muted"> · {sys.data.branch ?? "detached"} @ {sys.data.commit}</span>}
                  {sys.data && sys.data.branch !== "main" && (sys.data.branch || sys.data.commit) &&
                    <span className="small" style={{ display: "block", color: "var(--data-orange-text)" }}>Not on main: a version under test. Run update.ps1 to return to main.</span>}
                </span>],
                ["Developed by", <span>Michele Isotti <a className="mono small" href="https://orcid.org/0009-0002-7727-4942" target="_blank" rel="noreferrer">ORCID 0009-0002-7727-4942</a><br />DeFENS, University of Milan · DiSAFA, University of Turin</span>],
                ["License", <span>GNU AGPL v3.0 or later <span className="muted">(AGPL-3.0-or-later) · free software, no warranty</span></span>],
                ["Source code", <a className="mono" href="https://github.com/micheleisotti/fermentation-manager-2" target="_blank" rel="noreferrer">github.com/micheleisotti/fermentation-manager-2</a>],
              ].map(([k, v]) => (
                <div key={String(k)} className="row between" style={{ minHeight: 52, borderBottom: "1px solid var(--divider)", gap: 16 }}>
                  <span className="muted">{k}</span><span style={{ textAlign: "right" }}>{v}</span>
                </div>
              ))}
            </div>
            <details>
              <summary className="small" style={{ cursor: "pointer", padding: "8px 0" }}>Third-party software</summary>
              <div className="stack" style={{ gap: 14, paddingTop: 4 }}>
                <span className="xs muted">FM2 is built on these open-source components, each under its own licence. If your results depend on a method below, cite it as well.</span>
                {THIRD_PARTY.map((g) => (
                  <div key={g.group} className="stack" style={{ gap: 6 }}>
                    <b className="small">{g.group}</b>
                    <ul className="small" style={{ margin: 0, paddingLeft: 20 }}>
                      {g.items.map((i) => (
                        <li key={i.name}><b>{i.name}</b> <span className="muted">· {i.licence} · {i.use}</span>
                          {i.cite && <div className="xs muted">{i.cite}</div>}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
            <details>
              <summary className="small" style={{ cursor: "pointer", padding: "8px 0" }}>What changed in each version</summary>
              <div className="stack" style={{ gap: 12, paddingTop: 4 }}>
                {CHANGELOG.map((c) => (
                  <div key={c.version} className="stack" style={{ gap: 2 }}>
                    <span><b className="mono">{c.version}</b> <span className="xs muted">{c.date}</span></span>
                    <ul className="small" style={{ margin: 0, paddingLeft: 20 }}>{c.items.map((t) => <li key={t}>{t}</li>)}</ul>
                  </div>
                ))}
              </div>
            </details>
          </Section>
        </div>
      </div>
    </>
  );
}


const DRIVER_OPTS = [{ k: "ez2control", label: "ez2-Control (Applikon)" }, { k: "simulator", label: "Simulator" }];
const STATUS_TEXT: Record<Bioreactor["status"], string> = { connected: "Connected", simulated: "Simulated", not_reachable: "Not reachable", disabled: "Disabled", starting: "Starting…" };

/** Bioreactors & probes (2.3): name, driver, address and reading interval per bioreactor, applied without restarting the service. */
function BioreactorsSection({ sampling }: { sampling?: number }) {
  const ctx = useUser();
  const list = usePolling(api.bioreactors, 10000);
  const [edit, setEdit] = useState<Record<string, Partial<Bioreactor>>>({});
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [test, setTest] = useState<Record<string, string>>({});
  const admin = !ctx || ctx.can("admin");
  const val = <K extends keyof Bioreactor>(b: Bioreactor, k: K) => (edit[b.id]?.[k] ?? b[k]) as Bioreactor[K];
  const change = (b: Bioreactor, patch: Partial<Bioreactor>) => setEdit({ ...edit, [b.id]: { ...edit[b.id], ...patch } });
  const save = async (b: Bioreactor, confirm = false) => {
    setMsg(null);
    const e = edit[b.id] ?? {};
    try {
      await api.patchBioreactor(b.id, { name: e.name, driver: e.driver, address: e.address, interval_s: e.interval_s, enabled: e.enabled, confirm });
      const { [b.id]: _, ...rest } = edit; setEdit(rest); list.refresh();
      setMsg({ kind: "good", text: `${val(b, "name")}: saved and applied.` });
    } catch (x) {
      const m = (x as Error).message;
      if (!confirm && /experiment|confirm/i.test(m) && window.confirm(`${m}\n\nApply anyway?`)) return save(b, true);
      setMsg({ kind: "alert", text: m });
    }
  };
  return (
    <Section id="bioreactors" title="Bioreactors & probes"
      sub={<>Each bioreactor: name shown everywhere, controller driver and address, and how often it is read (2–300 s; default 5 s).
        Changes apply at once, without restarting the service.{!admin && " Only an administrator can change them."}</>}>
      <div className="grid-cards">
        {(list.data ?? []).map((b) => {
          const dirty = !!edit[b.id];
          return (
            <fieldset key={b.id} className="plain stack" disabled={!admin}
              style={{ border: "1px solid var(--outline-variant)", borderRadius: 12, padding: 16, gap: 10 }}>
              <div className="row between">
                <span className="row" style={{ gap: 10 }}>
                  <span className="pill mono" style={{ background: "#003366", color: "#fff", borderColor: "transparent", height: 28 }}>{b.id}</span>
                  <b>{b.name}</b>
                </span>
                <span className="row small" style={{ gap: 6 }} title={b.error ?? ""}>
                  <span className={`dot ${b.status === "connected" || b.status === "simulated" ? "ok" : b.status === "not_reachable" ? "bad" : "idle"}`} />
                  {STATUS_TEXT[b.status]}{b.last_reading_age_s != null && b.status !== "disabled" ? ` · ${Math.round(b.last_reading_age_s)} s ago` : ""}</span>
              </div>
              <label className="field">Name<input value={val(b, "name")} maxLength={60} onChange={(e) => change(b, { name: e.target.value })} /></label>
              <div className="row" style={{ alignItems: "flex-start" }}>
                <label className="field" style={{ flex: "1 1 160px" }}>Driver
                  <select value={val(b, "driver")} onChange={(e) => change(b, { driver: e.target.value })}>
                    {DRIVER_OPTS.map((d) => <option key={d.k} value={d.k}>{d.label}</option>)}
                  </select></label>
                <label className="field" style={{ flex: "1 1 150px" }}>Address (IP)
                  <input className="mono" value={val(b, "address")} disabled={val(b, "driver") === "simulator"} placeholder="192.168.1.x"
                    onChange={(e) => change(b, { address: e.target.value.trim() })} /></label>
                <label className="field" style={{ flex: "0 1 110px" }}>Read every (s)
                  <input className="mono" inputMode="decimal" value={String(val(b, "interval_s"))}
                    onChange={(e) => change(b, { interval_s: Number(e.target.value.replace(",", ".")) || (e.target.value as unknown as number) })} /></label>
              </div>
              {(Number(val(b, "interval_s")) < 5 || Number(val(b, "interval_s")) > 60) && (
                <span className="xs" style={{ color: "var(--data-orange-text)" }}>
                  {Number(val(b, "interval_s")) < 5 ? "Under 5 s: more load on the controller and a larger database." : "Over 60 s: dosing rates and alerts become coarse."}</span>)}
              <label className="row small" style={{ gap: 8 }}>
                <input type="checkbox" checked={val(b, "enabled")} onChange={(e) => change(b, { enabled: e.target.checked })} style={{ width: 18, height: 18 }} />
                Enabled (read and shown)</label>
              {b.active_experiment && <span className="xs muted">In use by <span className="mono">{b.active_experiment}</span>: changing driver or address asks for confirmation.</span>}
              {test[b.id] && <span className="xs">{test[b.id]}</span>}
              <div className="row" style={{ gap: 8 }}>
                <button className="btn filled" disabled={!dirty} onClick={() => save(b)}>Save</button>
                {dirty && <button className="btn text" onClick={() => { const { [b.id]: _, ...rest } = edit; setEdit(rest); }}>Discard</button>}
                <button className="btn text" onClick={async () => {
                  setTest({ ...test, [b.id]: "Testing…" });
                  try { const r = await api.testBioreactor(b.id, { driver: val(b, "driver"), address: val(b, "address") });
                    setTest({ ...test, [b.id]: r.ok ? "✓ The controller answered." : `✗ ${r.error ?? "No answer"}` }); }
                  catch (x) { setTest({ ...test, [b.id]: `✗ ${(x as Error).message}` }); }
                }}>Test connection</button>
                {b.address && b.driver === "ez2control" && <a className="btn text" href={`http://${b.address}`} target="_blank" rel="noreferrer">Controller web UI</a>}
                {admin && <button className="btn text" style={{ color: b.experiments === 0 ? "#b30020" : undefined }} disabled={b.experiments > 0}
                  title={b.experiments > 0 ? `Used by ${b.experiments} experiment${b.experiments === 1 ? "" : "s"}: disable it instead` : undefined}
                  onClick={async () => {
                    if (!window.confirm(`Remove ${b.name}? It has no experiments.`)) return;
                    try { await api.deleteBioreactor(b.id); list.refresh(); setMsg({ kind: "good", text: `${b.name} removed.` }); }
                    catch (x) { setMsg({ kind: "alert", text: (x as Error).message }); }
                  }}>Remove</button>}
              </div>
              {admin && b.experiments > 0 && <span className="xs muted">Cannot be removed: used by {b.experiments} experiment{b.experiments === 1 ? "" : "s"}. Untick Enabled to stop reading it.</span>}
            </fieldset>
          );
        })}
      </div>
      {admin && <button className="btn outlined" style={{ alignSelf: "flex-start" }} onClick={async () => {
        try { await api.createBioreactor({ driver: "simulator", enabled: false }); list.refresh(); setMsg({ kind: "good", text: "Bioreactor added (disabled): set driver and address, then enable it." }); }
        catch (x) { setMsg({ kind: "alert", text: (x as Error).message }); }
      }}><Icon name="plus" size={18} />Add bioreactor</button>}
      <span className="xs muted">Probes are those of each controller; external probes (other instruments) will appear here as their drivers are added.
        Actuator assignments, calibration and interlocks stay on the controller's display.{sampling ? ` Default reading interval: ${sampling} s.` : ""}</span>
      {msg && <div className={`banner ${msg.kind} small`} role="status">{msg.text}</div>}
    </Section>
  );
}


/** Settings › Analysis code (2.3.2): what each script does, its libraries and references, and the code itself. */
function AnalysisCode() {
  const info = usePolling(() => api.analysisCode(), 3_600_000, []);
  const [open, setOpen] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const show = async (name: string) => { setOpen(name); setSrc(null); try { setSrc((await api.analysisCodeFile(name)).source); } catch (x) { setSrc(`Could not load: ${(x as Error).message}`); } };
  if (!info.data) return <span className="muted small">Loading…</span>;
  return (
    <>
      <div className="stack" style={{ gap: 0 }}>
        {info.data.files.map((f) => (
          <div key={f.name} className="stack code-file" style={{ gap: 4 }}>
            <span className="row" style={{ gap: 8, justifyContent: "space-between" }}>
              <span><b>{f.title}</b> <span className="mono xs muted">{f.name} · {f.lines} lines · {f.sha256}</span></span>
              <span className="row" style={{ gap: 4 }}>
                <button className="btn text small" onClick={() => show(f.name)}>Read</button>
                <a className="btn text small" href={f.url} target="_blank" rel="noreferrer">Release file</a>
              </span>
            </span>
            <span className="small">{f.what}</span>
            <span className="xs muted">Libraries: {f.libraries.join(", ")}</span>
            {f.references.length > 0 && <span className="xs muted">References: {f.references.join("; ")}</span>}
          </div>
        ))}
      </div>
      <span className="xs muted">Version {info.data.version}{info.data.doi ? <> · DOI <a className="mono" href={`https://doi.org/${info.data.doi}`} target="_blank" rel="noreferrer">{info.data.doi}</a></> : ""}.
        When citing results, cite FM2 (How to cite), the models and tests listed above and SciPy: {info.data.scipy_citation}.
        The "Release file" link works once this version has been released on GitHub.</span>
      {open && (
        <SidePanel title={open} sub={`FM2 v${info.data.version} · read-only`} onClose={() => setOpen(null)}>
          {src == null ? <span className="muted small">Loading…</span> : <pre className="code-view">{src}</pre>}
        </SidePanel>
      )}
    </>
  );
}


/** Settings › Updates (2.3.2): new release available? Update now (administrators), never during an experiment. */
function UpdatesSection() {
  const ctx = useUser();
  const admin = !ctx || ctx.can("admin");
  const info = usePolling(() => api.updateInfo(), 60_000, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const u = info.data;
  const updateNow = async () => {
    if (!u?.latest || !window.confirm(`Update FM2 from ${u.current} to ${u.latest.version}? The service restarts: the app is unavailable for a minute or two.`)) return;
    setBusy("Starting the update…"); setMsg(null);
    try {
      await api.updateNow();
      setBusy("Updating: the app reloads by itself when the new version answers…");
      const until = Date.now() + 15 * 60_000;
      const poll = async () => {
        try { const h = await api.health(); if (h.version !== u.current) { window.location.reload(); return; } } catch { /* restarting */ }
        if (Date.now() < until) window.setTimeout(poll, 4000);
        else { setBusy(null); setMsg({ kind: "alert", text: "No new version after 15 minutes: see the Updates section and the events." }); info.refresh(); }
      };
      window.setTimeout(poll, 8000);
    } catch (x) { setBusy(null); setMsg({ kind: "alert", text: (x as Error).message }); }
  };
  if (!u) return <span className="muted small">{info.error ? `Could not check: ${info.error}` : "Checking…"}</span>;
  const st = u.status;
  return (
    <>
      <span className="row" style={{ gap: 12, alignItems: "baseline" }}>
        <span>Installed <b className="mono">{u.current}</b></span>
        <span>Latest release <b className="mono">{u.latest?.version ?? "—"}</b></span>
        <button className="btn text small" onClick={async () => { setMsg(null); await api.updateInfo(true).catch(() => undefined); info.refresh(); }}>Check now</button>
      </span>
      {u.error && <span className="xs muted">{u.error}</span>}
      {u.available && u.latest ? (
        <div className="banner good stack" style={{ alignItems: "stretch", gap: 6 }}>
          <span><b>{u.latest.name || u.latest.version} is available.</b> <a href={u.latest.url} target="_blank" rel="noreferrer">Release notes</a></span>
          {u.latest.notes && <pre className="release-notes">{u.latest.notes}</pre>}
        </div>
      ) : !u.error && <span className="small muted">FM2 is up to date.</span>}
      {u.blocked && u.available && <div className="banner warn small"><Icon name="warn" size={18} />{u.blocked}</div>}
      {u.available && !u.task_installed && (
        <span className="xs muted">Updating from the app is not set up on this PC yet. Once, as administrator on the lab PC:
          <code className="mono"> powershell -ExecutionPolicy Bypass -File C:\FermentationManager\deploy\windows\install-update-task.ps1</code></span>)}
      {admin ? (
        <button className="btn filled" style={{ alignSelf: "flex-start" }} disabled={!u.can_update || !!busy} onClick={updateNow}>
          {busy ? "Updating…" : u.available && u.latest ? `Update now to ${u.latest.version}` : "Update now"}</button>
      ) : u.available && <span className="xs muted">Ask an administrator to update.</span>}
      {busy && <div className="banner small"><Icon name="info" size={18} />{busy}</div>}
      {msg && <div className={`banner ${msg.kind} small`}>{msg.text}</div>}
      {st && st.state !== "running" && st.finished && (
        <span className="xs muted">Last update: {new Date(st.finished).toLocaleString()} ·{" "}
          {st.state === "done" ? `${st.from} → ${st.to}, by ${st.by}` : `to ${st.ref} failed (${st.message})${st.rolled_back ? ", back to the previous version" : ""}`}</span>)}
      {st?.state === "running" && <span className="xs muted">An update is in progress (started by {st.by}).</span>}
      <span className="xs muted">Updates are refused while an experiment is preparing or fermenting. If the new version does not start, FM2 goes back to the previous one by itself.</span>
    </>
  );
}


function b64ToBytes(b64: string): ArrayBuffer {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}

function deviceGuess(): string {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Device";
  const br = /Edg\//.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
  return br ? `${os} · ${br}` : os;
}

/** Settings › Notifications › This device (2.3.2): push notifications to the app, with the steps for each system. */
function PushThisDevice() {
  const info = usePolling(() => api.pushInfo(), 60_000, []);
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad/.test(ua);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const supported = window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [perm, setPerm] = useState<string>(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  const [label, setLabel] = useState(deviceGuess());
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: string; text: string } | null>(null);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then(setSub).catch(() => undefined);
  }, [supported]);
  const enable = async () => {
    if (!info.data) return;
    setBusy(true); setMsg(null);
    try {
      const p = await Notification.requestPermission(); setPerm(p);
      if (p !== "granted") { setHelp(true); throw new Error("Notifications are blocked for this site: allow them (see the steps below) and try again."); }
      const reg = await navigator.serviceWorker.ready;
      const s = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(info.data.public_key) });
      await api.pushSubscribe(s.toJSON(), label.trim() || deviceGuess(), alertsOnly);
      setSub(s); info.refresh();
      setMsg({ kind: "good", text: "Notifications are on for this device. Send a test to check." });
    } catch (x) { setMsg({ kind: "alert", text: (x as Error).message }); }
    finally { setBusy(false); }
  };
  const disable = async () => {
    if (!sub) return;
    setBusy(true);
    try { await api.pushUnsubscribe({ endpoint: sub.endpoint }); await sub.unsubscribe(); setSub(null); info.refresh(); setMsg({ kind: "good", text: "Notifications are off for this device." }); }
    catch (x) { setMsg({ kind: "alert", text: (x as Error).message }); }
    finally { setBusy(false); }
  };
  return (
    <div className="card push-box stack" style={{ gap: 10 }}>
      <span className="row between" style={{ gap: 8 }}>
        <b>App notifications on this device</b>
        <span className={`run-chip ${sub ? "ok" : ""}`}><span className={`dot ${sub ? "ok" : "idle"}`} />{sub ? "On" : "Off"}</span>
      </span>
      {!supported ? (
        <span className="small">{ios && !standalone
          ? <>On iPhone, notifications work only in the app added to the Home screen: open FM2 in Safari, tap Share › <b>Add to Home Screen</b>, open it from its icon and come back here.</>
          : !window.isSecureContext ? <>This page is not on HTTPS: open FM2 with its secure address (Settings › Remote access) or on the lab PC.</>
          : <>This browser does not support app notifications: use Chrome, Edge, Firefox or Safari (iPhone: app on the Home screen).</>}</span>
      ) : sub ? (
        <span className="row" style={{ gap: 8 }}>
          <button className="btn tonal" disabled={busy} onClick={async () => { try { await api.pushTest(); setMsg({ kind: "good", text: "Test sent: it should appear within a few seconds." }); } catch (x) { setMsg({ kind: "alert", text: (x as Error).message }); } }}>Send a test</button>
          <button className="btn text" disabled={busy} onClick={disable}>Turn off on this device</button>
        </span>
      ) : (
        <div className="row" style={{ gap: 8, alignItems: "flex-end" }}>
          <label className="field" style={{ flex: "1 1 200px" }}><span>Device name</span>
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} /></label>
          <label className="row small" style={{ gap: 6, height: 44 }}><input type="checkbox" checked={alertsOnly} onChange={(e) => setAlertsOnly(e.target.checked)} />Alerts only</label>
          <button className="btn filled" disabled={busy || !info.data} onClick={enable}>Turn on</button>
        </div>
      )}
      {perm === "denied" && <span className="xs" style={{ color: "var(--alert-text)" }}>Notifications are blocked for this site in the browser or system settings.</span>}
      {msg && <div className={`banner ${msg.kind} small`}>{msg.text}</div>}
      <button className="btn text small" style={{ alignSelf: "flex-start", padding: 0 }} aria-expanded={help} onClick={() => setHelp(!help)}>
        {help ? "Hide the steps" : "How to turn them on (Android, iPhone, computer)"}</button>
      {help && (
        <div className="stack small push-help" style={{ gap: 8 }}>
          <span><b>Android</b> — in Chrome (or the installed app) press <b>Turn on</b> and choose <b>Allow</b>. If nothing is asked: Chrome › ⋮ › Settings › Site settings › Notifications › allow this address; in Android settings › Apps › Chrome (or FM2) › Notifications must be on.</span>
          <span><b>iPhone / iPad</b> (iOS 16.4 or later) — in Safari: Share › <b>Add to Home Screen</b>; open FM2 from the new icon, come here, <b>Turn on</b>, <b>Allow</b>. They then appear like those of any app (Settings › Notifications › FM2).</span>
          <span><b>Computer</b> (Chrome, Edge, Firefox) — <b>Turn on</b>, then <b>Allow</b> in the box near the address bar. Notifications arrive while the browser is running (also in the background). Windows: Settings › System › Notifications › the browser must be allowed; Mac: System Settings › Notifications › the browser.</span>
          <span className="muted">Each device is registered once. Which events are sent is the same list as below; "Alerts only" limits this device to alerts. The lab PC needs internet to send them.</span>
        </div>
      )}
      {(info.data?.devices.length ?? 0) > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="xs muted">Devices receiving notifications</span>
          {info.data!.devices.map((d) => (
            <span key={d.id} className="row between small" style={{ gap: 8 }}>
              <span>{d.label} <span className="xs muted">· {d.user}{d.alerts_only ? " · alerts only" : ""}{d.last_error ? ` · last error: ${d.last_error}` : ""}</span></span>
              <button className="btn text small" onClick={async () => { await api.pushUnsubscribe({ id: d.id }); info.refresh(); }}>Remove</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}


/** Settings › Manual (2.3.2): the manual shipped with this version (docs/manual), Italian or English. */
function ManualView() {
  const [lang, setLang] = useState<"it" | "en">(() => {
    try { const v = localStorage.getItem("fm2-manual-lang"); if (v === "it" || v === "en") return v; } catch { /* storage off */ }
    return navigator.language.toLowerCase().startsWith("it") ? "it" : "en";
  });
  const m = usePolling(() => api.manual(lang), 3_600_000, [lang]);
  const pick = (l: "it" | "en") => { setLang(l); try { localStorage.setItem("fm2-manual-lang", l); } catch { /* storage off */ } };
  return (
    <>
      <div className="row between" style={{ gap: 8 }}>
        <div className="segmented" role="radiogroup" aria-label="Language" style={{ height: 36, width: 200 }}>
          {(["it", "en"] as const).map((l) => <button key={l} role="radio" aria-checked={lang === l} className={lang === l ? "on" : ""} style={{ flex: "1 1 0" }} onClick={() => pick(l)}>{l === "it" ? "Italiano" : "English"}</button>)}
        </div>
        {m.data && <a className="btn text small" href={m.data.url} target="_blank" rel="noreferrer">Open on GitHub</a>}
      </div>
      {m.data ? <Markdown text={m.data.markdown} /> : <span className="muted small">{m.error ?? "Loading…"}</span>}
    </>
  );
}
