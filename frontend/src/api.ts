// Thin typed client for the fm2 backend (/api).

/** Control type and loop parameters as read from the controller; deadband_enabled false = the
 *  controller does not use (nor show) a dead band on that loop. */
export type LoopControlState = { mode: string | null; pid: Record<string, number> | null; deadband_enabled?: boolean | null };

export type Status = "planned" | "preparing" | "fermenting" | "completed" | "aborted";

export interface Experiment {
  rules?: Rule[] | null; rule_state?: Record<string, RuleState> | null;
  id: number; code: string; name: string; planned_date: string | null; strain: string;
  medium_id: number | null; buffer_id: number | null; working_volume_ml: number | null;
  reactor_id: string; status: Status; profile_id: number | null;
  parallel_run_code: string | null; parallel_partner_codes: string[]; channels: Channel[];
  notes: string; started_at: string | null; ended_at: string | null; updated_at: string;
  archived: boolean; end_note: string | null; author: string; n_sessions: number; created_at: string;
  buffer_volume_ml?: number | null; buffer_molarity?: number | null; buffer_equivalents?: number | null;
  plan_params: PlanParams | null; profile_modified: boolean; profile_changed: boolean; profile_name: string | null; prepared_at: string | null; plan_snapshot: Record<string, unknown> | null;
}

/** Controller parameters of a plan (copied from a profile, editable). */
export interface PlanParams {
  ph_setpoint: number | null; temperature_setpoint: number | null; stirrer_setpoint: number | null;
  ph_control_mode: string | null; ph_pid: Record<string, number | null> | null;
  ph_low_limit: number | null; ph_high_limit: number | null; temperature_low_limit: number | null; temperature_high_limit: number | null;
  temperature_control_mode?: string | null; temperature_pid?: Record<string, number | null> | null;
  loop_assignments?: LoopAssignments | null;
  channel_params?: ChannelParams | null;
}

/** Other channels of a plan/profile (2.3): saved with the plan, loaded on the controller only after verification. */
export type ChannelParams = Partial<Record<Channel, { setpoint: number | null; low: number | null; high: number | null;
  mode?: string | null; params?: Record<string, number | null> | null }>>;

/** Per loop: actuators (and cascade loops) a profile was made for, as read from a controller. */
export type LoopAssignments = Record<string, { id: number; name: string; side: number; kind: string }[]>;
export interface LoopActuator { id: number; name: string; side: number; kind: string; pump: boolean; calibrated: boolean | null;
  dose_monitoring: boolean | null; unit: string; side_label?: string }
export interface LoopInfo { key: string; label: string; sensor: number; name: string; available: number; installed: boolean;
  active: boolean | null; control_type: string | null; value: string | null; setpoint: number | null; has_actuator: boolean | null;
  actuators: LoopActuator[]; drives: string | null; probe: string | null; warnings: string[] }
export interface LoopConfigView { reachable: boolean; message?: string; loops: LoopInfo[]; unassigned_pumps: LoopActuator[];
  assignments: LoopAssignments; free_outputs?: (LoopActuator & { gas?: boolean })[]; not_installed?: { kind: "input" | "output"; id: number; name: string }[] }
export interface PumpInfo { id: number; name: string; calibrated: boolean | null; blocked: string | null; counter_ml: number | null; running: boolean; seconds: number | null }

export type Channel = "temperature" | "ph" | "stirrer" | "do2" | "level" | "redox";
export const DEFAULT_CHANNELS: Channel[] = ["temperature", "ph", "stirrer"];

export interface Snapshot {
  ph: number | null; ph_setpoint: number | null; temperature: number | null; temperature_setpoint: number | null;
  stirrer: number | null; stirrer_setpoint: number | null; base_cumulative_ml: number | null; base_pump_pct: number | null;
  ph_low_limit: number | null; ph_high_limit: number | null;
  temperature_low_limit: number | null; temperature_high_limit: number | null;
  extra?: Partial<Record<"do2" | "do2_setpoint" | "do2_low_limit" | "do2_high_limit" | "heating_pct" | "cooling_pct" |
    "stirrer_out_rpm" | "stirrer_low_limit" | "stirrer_high_limit" | "n2_pct" | "air_pct" | "acid_cumulative_ml" | "acid_pump_pct" | "level_contact" |
    "antifoam_cumulative_ml" | "antifoam_pct" | "redox_mv", number>>;
}

/** 2.3.2: someone logged in on the controller's display or web UI: FM2's commands are blocked (readings go on). */
export interface LockState { locked: boolean; locked_for_s: number | null; checking: boolean }

export interface LiveReactor {
  reactor_id: string; name?: string; interval_s?: number; online: boolean; last_reading_age_s: number | null; error: string | null;
  lock?: LockState | null;
  snapshot: Snapshot | null; ph_control: LoopControlState | null;
  temperature_control?: LoopControlState | null;
  experiment: { id: number; code: string; name: string; strain: string; status: Status; t_h: number; parallel_run: string | null; channels: Channel[] } | null;
}

export interface Named { id: number; name: string; description: string; archived: boolean; n_used: number;
  molarity?: number | null; equivalents?: number | null }
export interface Profile {
  id: number; name: string; ph_setpoint: number | null; temperature_setpoint: number | null; stirrer_setpoint: number | null;
  ph_control_mode: string | null; ph_pid: Record<string, number> | null; notes: string;
  ph_low_limit: number | null; ph_high_limit: number | null;
  temperature_low_limit: number | null; temperature_high_limit: number | null;
  temperature_control_mode: string | null; temperature_pid: Record<string, number> | null; loop_assignments: LoopAssignments | null;
  channel_params?: ChannelParams | null;
  updated_at?: string | null; n_experiments?: number;
}
export type ProfileBody = Omit<Profile, "id" | "updated_at" | "n_experiments">;
export interface PlanCheckRow { parameter: string; plan: unknown; controller: unknown; match: boolean; read_only?: boolean }
export interface PlanCheck { reachable: boolean; message?: string; reactor_free?: boolean; rows: PlanCheckRow[];
  assignment_differences?: Record<string, string> }
export type ExperimentDraft = { name: string; reactor_id: string; planned_date?: string | null; strain?: string;
  medium_id?: number | null; buffer_id?: number | null; working_volume_ml?: number | null; profile_id?: number | null; notes?: string;
  channels?: Channel[]; plan_params?: PlanParams | null; buffer_volume_ml?: number | null; rules?: Rule[] | null };

/** 2.3.2: rules run by FM2 during the fermentation (backend fm2/rules.py). */
export type RuleTrigger =
  | { type: "time"; start_h: number; every_min?: number | null; times?: number | null }
  | { type: "threshold"; probe: "ph" | "temperature" | "do2" | "stirrer"; op: "above" | "below"; value: number; gap_min: number; times?: number | null }
  | { type: "event"; event: string; every_min?: number | null; times?: number | null };
export type RuleAction =
  | { type: "dose"; pump: number; seconds: number; max_total_ml: number }
  | { type: "setpoint"; channel: "temperature" | "ph" | "stirrer" | "do2"; value: number };
export interface Rule { id?: string; name: string; enabled?: boolean; trigger: RuleTrigger; action: RuleAction }
export interface RuleState { runs: number; last_h: number | null; total_ml: number; done: boolean; unmeasured_pulses?: number }

export interface Readings { columns: string[]; rows: (number | null)[][] }
export interface Measurement { id: number; variable_id: number; variable_name: string; sampled_at: string; t_h: number; value: number; unit: string; note: string; author: string; volume_taken_ml?: number | null }
export interface TimelineItem { at: string; t_h: number | null; category: "detected" | "alert" | "loops" | "info" | "change" | "sampling";
  title: string; detail: string; severity: string; author: string | null }
export interface Bioreactor { id: string; name: string; driver: string; driver_label: string; address: string; interval_s: number;
  enabled: boolean; position: number; status: "connected" | "simulated" | "not_reachable" | "disabled" | "starting"; error: string | null;
  last_reading_age_s: number | null; active_experiment: string | null; experiments: number; interval_warning: boolean }
export interface ReactorHistory { interval_s: number; window_h: number; points: ({ ts: string } & Record<string, number | null | string>)[] }
export interface TemplateData { strain?: string; medium_id?: number | null; buffer_id?: number | null; buffer_volume_ml?: number | null;
  working_volume_ml?: number | null; profile_id?: number | null; plan_params?: PlanParams | null; channels?: Channel[] | null; notes?: string; rules?: unknown[] }
export interface Template { id: number; name: string; description: string; data: TemplateData; archived: boolean; author: string;
  updated_at: string; profile_name: string | null; medium_name: string | null; buffer_name: string | null }
export interface Variable { id: number; name: string; unit: string; category: string; archived: boolean; n_measurements: number }
export interface EventItem { id: number; experiment_id: number | null; reactor_id: string; kind: string; severity: "alert" | "info" | "good"; message: string; t_h: number | null; at: string }
export interface RateBin { t_start_h: number; t_end_h: number; rate_ml_min: number | null; complete: boolean }
export interface CommandResult { parameter: string; old_value: number | null; requested_value: number; readback_value: number | null; status: string; message: string; warnings: string[] }

export interface FitParams {
  model: string; lag_h: number; lag_se: number; mu_max_per_h: number; mu_max_se: number; t_mu_max_h: number;
  A_ln: number; A_se: number; X0: number; X_max: number; doubling_time_h: number; r_squared: number; rmse: number; n_points: number; n_times: number; warnings: string[];
}
export interface BaseDosing {
  total_ml: number | null; peak_rate_ml_min: number | null; t_peak_h: number | null; t_half_total_h: number | null;
  last_hour_rate_ml_min: number | null; n_doses: number | null; base_per_final_od: number | null;
}
export interface EstimatedEnd { t_end_h: number | null; t_notified_h: number | null; fraction: number; hold_h: number; window_h: number;
  t_acid_h?: number | null; t_exp_h?: number | null; t_exp_end_h?: number | null }
export interface LoopPerformance {
  loop: string; label: string; unit: string; tolerance: number; regulated: boolean; t_reached_h: number | null;
  regulated_h: number | null; loop_state_recorded: boolean; setpoint_mean: number | null; setpoint_changes: number;
  mean: number | null; sd: number | null; bias: number | null; mae: number | null; rmse: number | null;
  max_above: number | null; max_below: number | null; within_tol_pct: number | null; crossings_per_h: number | null; overshoot: number | null;
  control_mode?: string | null; hints?: { kind: "ok" | "hint" | "note"; text: string }[];
}
export interface DoseEpisodes {
  counter: string; n: number; ph_start_median: number | null; ph_start_range: number[] | null; ph_stop_median: number | null;
  ph_peak_median: number | null; volume_median_ml: number | null; interval_median_min: number | null;
  setpoint_mean: number | null; start_below_setpoint_median: number | null;
}
export interface AnalysisResult {
  experiment: { id: number; code: string; reactor_id: string; channels: Channel[];
    partner: { id: number; code: string; reactor_id: string; status: Status; parallel_run: string } | null };
  summary: { recorded_h: number | null; final_od: number | null; max_afu: number | null; total_base_ml: number | null;
    peak_base_rate_ml_min: number | null; out_of_limit_events: number; t_end_h?: number | null;
    t_exp_h?: number | null; t_exp_end_h?: number | null };
  models: Record<string, string>;
  manual: Record<string, { unit: string; category: string; t: number[]; mean: number[]; sd: (number | null)[]; n: number[] }>;
  fits: Record<string, { params?: FitParams; curve?: { t: number[]; y: number[] }; error?: string; skipped?: boolean }>;
  series_defs: { key: string; label: string; unit: string }[];
  series: { t: number[] } & Record<string, (number | null)[]>;
  base_dosing: BaseDosing | null; rate_bins: RateBin[]; step_h: number; bin_h: number;
  control?: { loops: LoopPerformance[]; doses: Record<string, DoseEpisodes> };
  estimated_end?: EstimatedEnd | null;
}

export interface SessionBody { name: string; members: Record<number, string>; conditions: string[]; fit_variable: string; model: string }
export interface SessionInfo extends SessionBody {
  id: number; code: string; author: string; created_at: string; updated_at: string; n_by_condition: Record<string, number>;
}
export interface CondSummary { n: number; mean: number | null; sd: number | null }
export interface SessionComparison {
  key: string; label: string; unit: string; source: string; test: string; statistic: number | null; p_value: number | null;
  difference: number | null; ci95: [number, number] | null; warning: string | null;
  posthoc: { a: string; b: string; difference: number; p_adj: number; ci95: [number, number] }[];
  conditions: Record<string, CondSummary>;
}
export interface SessionCurve { t: number[]; mean: number[]; sd: (number | null)[]; n: number; warning: string | null; fit?: { t: number[]; y: number[] } | null }
export interface SessionResults extends SessionInfo {
  models: Record<string, string>; comparisons: SessionComparison[]; variable: string; step_h: number;
  variable_options: { key: string; label: string; unit: string; manual: boolean; category: string | null; fit: boolean }[];
  curves: Record<string, SessionCurve | null>;
  parallel_run_flags: { parallel_run: string; date: string | null; same_condition: boolean; experiments: { code: string; condition: string }[] }[];
  experiments: { id: number; code: string; name: string; strain: string; reactor_id: string; date: string | null; parallel_run: string | null;
    condition: string; values: Record<string, number | null>; fit_error: string | null; fit_warnings: string[] }[];
}

export interface UserInfo { id: number; name: string; has_pin: boolean; archived: boolean; guest: boolean;
  role?: "observer" | "operator" | "admin"; effective_role?: "observer" | "operator" | "admin" }
const TOKEN_KEY = "fm2.token";
export function getToken(): string {
  try { return localStorage.getItem(TOKEN_KEY) ?? ""; } catch { return ""; }
}
export function setToken(t: string | null): void {
  try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
}

// Connection state with the lab PC, for the "connection lost" banner
type ConnListener = (online: boolean, lastOk: number) => void;
const connListeners = new Set<ConnListener>();
let connOnline = true;
let connLastOk = Date.now();
export function onConnection(fn: ConnListener): () => void {
  connListeners.add(fn);
  fn(connOnline, connLastOk);
  return () => { connListeners.delete(fn); };
}
function setConn(ok: boolean) {
  if (ok) connLastOk = Date.now();
  if (ok !== connOnline || ok) {
    const changed = ok !== connOnline;
    connOnline = ok;
    if (changed) connListeners.forEach((f) => f(connOnline, connLastOk));
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const tok = getToken();
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { ...init, headers: { "Content-Type": "application/json", ...(tok ? { "X-FM2-Token": tok } : {}) } });
  } catch {
    setConn(false);
    throw new Error("No connection to the lab PC");
  }
  // 502/503/504 without our JSON body = the proxy could not reach the server (e.g. service restarting)
  const proxyDown = r.status >= 502 && r.status <= 504 && !(r.headers.get("content-type") ?? "").includes("json");
  setConn(!proxyDown);
  if (proxyDown) throw new Error("The lab PC is not answering");
  if (!r.ok) {
    let detail = r.statusText;
    try { detail = (await r.json()).detail ?? detail; } catch { /* not JSON */ }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  // 204 No Content (DELETE and similar): nothing to parse
  if (r.status === 204 || r.headers.get("content-length") === "0") return undefined as T;
  return r.json() as Promise<T>;
}

export interface AnalysisFile { name: string; title: string; what: string; libraries: string[]; references: string[];
  lines: number; sha256: string; url: string }

export interface UpdateInfo {
  current: string; available: boolean; error: string | null; task_installed: boolean; blocked: string | null; can_update: boolean;
  latest: { tag: string; version: string; name: string; notes: string; url: string; published: string | null } | null;
  status: { state: string; ref?: string; by?: string; from?: string; to?: string; message?: string; rolled_back?: boolean; finished?: string } | null;
}

export interface PushDevice { id: string; label: string; user: string; alerts_only: boolean; added: string; last_error: string | null }

export const api = {
  manual: (lang: "it" | "en") => req<{ lang: string; markdown: string; url: string }>(`/manual?lang=${lang}`),
  pushInfo: () => req<{ public_key: string; devices: PushDevice[] }>("/push"),
  pushSubscribe: (subscription: PushSubscriptionJSON, label: string, alerts_only: boolean) =>
    req<PushDevice>("/push/subscribe", { method: "POST", body: JSON.stringify({ subscription, label, alerts_only }) }),
  pushUnsubscribe: (b: { id?: string; endpoint?: string }) => req<{ removed: boolean }>("/push/unsubscribe", { method: "POST", body: JSON.stringify(b) }),
  pushTest: (id?: string) => req<{ sent: number; errors: string[] }>("/push/test", { method: "POST", body: JSON.stringify({ id }) }),
  updateInfo: (check = false) => req<UpdateInfo>(`/system/update${check ? "?check=true" : ""}`),
  updateNow: () => req<{ started: boolean; to: string }>("/system/update", { method: "POST" }),
  health: () => req<{ status: string; version: string }>("/health"),
  analysisCode: () => req<{ version: string; doi: string | null; scipy_citation: string; files: AnalysisFile[] }>("/analysis-code"),
  analysisCodeFile: (name: string) => req<{ name: string; source: string }>(`/analysis-code/${name}`),
  reactorLock: (rid: string, check = false) => req<LockState>(`/reactors/${rid}/lock${check ? "?check=true" : ""}`),
  live: () => req<LiveReactor[]>("/reactors/live"),
  experiments: (status?: string) => req<Experiment[]>(`/experiments${status ? `?status=${status}` : ""}`),
  experiment: (id: number) => req<Experiment>(`/experiments/${id}`),
  createExperiment: (body: ExperimentDraft) =>
    req<Experiment>("/experiments", { method: "POST", body: JSON.stringify(body) }),
  patchExperiment: (id: number, body: Partial<ExperimentDraft>) =>
    req<Experiment>(`/experiments/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  linkParallel: (id: number, partnerId: number) =>
    req<Experiment>(`/experiments/${id}/parallel`, { method: "POST", body: JSON.stringify({ partner_id: partnerId }) }),
  loopsState: (reactor: string) => req<LoopsState>(`/reactors/${reactor}/loops`),
  switchLoops: (reactor: string, loops: string[], on: boolean) => req<{ results: { loop: string; requested: boolean; readback: boolean | null; status: string; message: string }[] }>(
    `/reactors/${reactor}/loops`, { method: "POST", body: JSON.stringify({ loops, on }) }),
  counters: (reactor: string) => req<CountersState>(`/reactors/${reactor}/counters`),
  resetCounters: (reactor: string, counters: string[]) => req<{ results: { counter: string; before: number | null; after: number | null; status: string; message: string }[] }>(
    `/reactors/${reactor}/counters/reset`, { method: "POST", body: JSON.stringify({ counters }) }),
  reactorActivity: (reactor: string, hours = 72) => req<ReactorActivity>(`/reactors/${reactor}/activity?hours=${hours}`),
  loopConfig: (reactor: string, fresh = false) => req<LoopConfigView>(`/reactors/${reactor}/loop-config${fresh ? "?fresh=true" : ""}`),
  planCheck: (id: number) => req<PlanCheck>(`/experiments/${id}/plan-check`),
  loadProfile: (id: number) => req<{ results: { parameter: string; status: string; message?: string }[] }>(`/experiments/${id}/load-profile`, { method: "POST" }),
  media: () => req<Named[]>("/media"),
  buffers: () => req<Named[]>("/buffers"),
  createNamed: (kind: "media" | "buffers", name: string, description = "", extra: { molarity?: number | null; equivalents?: number | null } = {}) =>
    req<Named>(`/${kind}`, { method: "POST", body: JSON.stringify({ name, description, ...extra }) }),
  profiles: () => req<Profile[]>("/profiles"),
  createProfile: (body: ProfileBody) => req<Profile>("/profiles", { method: "POST", body: JSON.stringify(body) }),
  updateProfile: (id: number, body: ProfileBody) => req<Profile>(`/profiles/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteExperiment: (id: number, code: string) =>
    req<{ deleted: string }>(`/experiments/${id}?confirm=${encodeURIComponent(code)}`, { method: "DELETE" }),
  deleteProfile: (id: number) => req<{ deleted: number; unlinked_experiments: string[] }>(`/profiles/${id}`, { method: "DELETE" }),
  prepare: (id: number) => req<Experiment>(`/experiments/${id}/prepare`, { method: "POST" }),
  unprepare: (id: number) => req<Experiment>(`/experiments/${id}/unprepare`, { method: "POST" }),
  start: (id: number, checklist?: string[]) =>
    req<Experiment>(`/experiments/${id}/start`, { method: "POST", body: JSON.stringify({ checklist: checklist ?? null }) }),
  end: (id: number, outcome: "completed" | "aborted" = "completed", note = "", save_copy?: boolean) =>
    req<Experiment & { copy?: { path?: string; bytes?: number; error?: string } | null }>(`/experiments/${id}/end`,
      { method: "POST", body: JSON.stringify({ outcome, note, save_copy }) }),
  archiveCopy: (id: number, body: { format?: string; blocks?: string[]; resample_min?: number | null; model?: string }) =>
    req<{ path: string; bytes: number }>(`/experiments/${id}/archive-copy`, { method: "POST", body: JSON.stringify(body) }),
  setArchived: (id: number, archived: boolean) =>
    req<Experiment>(`/experiments/${id}`, { method: "PATCH", body: JSON.stringify({ archived }) }),
  namedAll: (kind: "media" | "buffers") => req<Named[]>(`/${kind}?include_archived=true`),
  updateNamed: (kind: "media" | "buffers", id: number, body: { name?: string; description?: string; archived?: boolean; molarity?: number | null; equivalents?: number | null }) =>
    req<Named>(`/${kind}/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteNamed: (kind: "media" | "buffers", id: number) => req<{ deleted: number }>(`/${kind}/${id}`, { method: "DELETE" }),
  variablesAll: () => req<Variable[]>("/variables?include_archived=true"),
  createVariable: (body: { name: string; unit: string; category: string }) =>
    req<Variable>("/variables", { method: "POST", body: JSON.stringify(body) }),
  updateVariable: (id: number, body: { name?: string; unit?: string; category?: string; archived?: boolean }) =>
    req<Variable>(`/variables/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteVariable: (id: number) => req<{ deleted: number }>(`/variables/${id}`, { method: "DELETE" }),
  readings: (id: number, sinceH = 0) => req<Readings>(`/experiments/${id}/readings?since_h=${sinceH}`),
  measurements: (id: number) => req<Measurement[]>(`/experiments/${id}/measurements`),
  addMeasurement: (id: number, body: { variable_id: number; value: number; sampled_at?: string; t_h?: number; unit?: string; note?: string; volume_taken_ml?: number | null }) =>
    req<Measurement>(`/experiments/${id}/measurements`, { method: "POST", body: JSON.stringify(body) }),
  variables: () => req<Variable[]>("/variables"),
  events: (id: number) => req<EventItem[]>(`/experiments/${id}/events`),
  timeline: (id: number) => req<TimelineItem[]>(`/experiments/${id}/timeline`),
  bioreactors: () => req<{ reactors: Bioreactor[] }>("/bioreactors").then((r) => r.reactors),
  createBioreactor: (body: { name?: string; driver?: string; address?: string; interval_s?: number; enabled?: boolean }) =>
    req<Bioreactor>("/bioreactors", { method: "POST", body: JSON.stringify(body) }),
  patchBioreactor: (id: string, body: { name?: string; driver?: string; address?: string; interval_s?: number; enabled?: boolean; position?: number; confirm?: boolean }) =>
    req<Bioreactor>(`/bioreactors/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteBioreactor: (id: string) => req<{ deleted: string }>(`/bioreactors/${id}`, { method: "DELETE" }),
  testBioreactor: (id: string, body: { driver?: string; address?: string }) =>
    req<{ ok: boolean; error?: string; values?: Record<string, unknown> }>(`/bioreactors/${id}/test`, { method: "POST", body: JSON.stringify(body) }),
  pumps: (id: string) => req<{ reachable: boolean; message?: string; pumps: PumpInfo[]; hold_timeout_s?: number; max_run_s?: number }>(`/reactors/${id}/pumps`),
  holdPump: (id: string, pump: number, start: boolean) => req<{ running: boolean; seconds: number }>(`/reactors/${id}/pumps/${pump}/hold?start=${start}`, { method: "POST" }),
  releasePump: (id: string, pump: number) => req<{ running: boolean }>(`/reactors/${id}/pumps/${pump}/release`, { method: "POST" }),
  assignActuator: (id: string, body: { loop: string; actuator_id: number; side: number; cascade?: boolean }) =>
    req<LoopConfigView & { confirmed: boolean }>(`/reactors/${id}/loop-assignment`, { method: "POST", body: JSON.stringify(body) }),
  reactorHistory: (id: string) => req<ReactorHistory>(`/reactors/${id}/history`),
  templates: () => req<Template[]>("/templates"),
  createTemplate: (body: { name: string; description?: string; data?: TemplateData; from_experiment_id?: number }) =>
    req<Template>("/templates", { method: "POST", body: JSON.stringify(body) }),
  updateTemplate: (id: number, body: { name?: string; description?: string; data?: TemplateData; archived?: boolean }) =>
    req<Template>(`/templates/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteTemplate: (id: number) => req<{ deleted: number }>(`/templates/${id}`, { method: "DELETE" }),
  recentEvents: () => req<EventItem[]>("/events/recent"),
  users: (archived = false) => req<UserInfo[]>(`/users${archived ? "?include_archived=true" : ""}`),
  me: () => req<{ user: UserInfo | null; role?: string; admins_exist?: boolean; client_local?: boolean }>("/auth/me"),
  firstAdmin: (id: number) => req<UserInfo>(`/users/${id}/first-admin`, { method: "POST" }),
  deleteUser: (id: number) => req<{ deleted: number; records: number }>(`/users/${id}`, { method: "DELETE" }),
  setRole: (id: number, role: string) => req<UserInfo>(`/users/${id}/role`, { method: "PUT", body: JSON.stringify({ role }) }),
  login: (user_id: number, pin?: string) => req<{ user: UserInfo; token: string }>("/auth/login", { method: "POST", body: JSON.stringify({ user_id, pin }) }),
  createUser: (name: string, pin?: string) => req<{ user: UserInfo; token: string }>("/users", { method: "POST", body: JSON.stringify({ name, pin: pin || null }) }),
  updateUser: (id: number, body: { name?: string; pin?: string; archived?: boolean }) =>
    req<{ user: UserInfo; token: string | null }>(`/users/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  telegramChats: (token: string) => req<{ chats: { id: string; name: string; type: string }[] }>(
    "/settings/notifications/telegram-chats", { method: "POST", body: JSON.stringify({ token }) }),
  sessions: () => req<SessionInfo[]>("/analysis-sessions"),
  session: (id: number) => req<SessionInfo>(`/analysis-sessions/${id}`),
  createSession: (body: SessionBody) => req<SessionInfo>("/analysis-sessions", { method: "POST", body: JSON.stringify(body) }),
  updateSession: (id: number, body: SessionBody) =>
    req<SessionInfo>(`/analysis-sessions/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteSession: (id: number) => req<{ deleted: string }>(`/analysis-sessions/${id}`, { method: "DELETE" }),
  sessionResults: (id: number, stepH: number, variable?: string) =>
    req<SessionResults>(`/analysis-sessions/${id}/results?step_h=${stepH}${variable ? `&variable=${encodeURIComponent(variable)}` : ""}`),
  analysisFull: (id: number, model = "gompertz", stepH = 1) =>
    req<AnalysisResult>(`/experiments/${id}/analysis?model=${model}&step_h=${stepH}`),
  analysis: (id: number, binH = 0.25) => req<{ rate_bins: RateBin[]; acid_rate_bins?: RateBin[]; estimated_end?: EstimatedEnd | null; base_dosing: Record<string, number | null> | null }>(`/experiments/${id}/analysis?bin_h=${binH}`),
  setpoint: (reactor: string, parameter: string, value: number, origin = "local") =>
    req<CommandResult>(`/reactors/${reactor}/setpoints`, { method: "POST", body: JSON.stringify({ parameter, value, origin }) }),
  limits: (reactor: string, parameter: string, low: number | null, high: number | null, origin = "local") =>
    req<CommandResult[]>(`/reactors/${reactor}/limits`, { method: "POST", body: JSON.stringify({ parameter, low, high, origin }) }),
  settings: () => req<AppSettings>("/settings"),
  putSettings: <K extends keyof AppSettings>(section: K, value: AppSettings[K]) =>
    req<AppSettings[K]>(`/settings/${section}`, { method: "PUT", body: JSON.stringify(value) }),
  testNotification: () => req<{ sent: boolean; channel: string }>("/settings/notifications/test", { method: "POST" }),
  backupStatus: () => req<BackupStatus>("/backup/status"),
  backupRun: () => req<BackupStatus & { file: string }>("/backup/run", { method: "POST" }),
  system: () => req<SystemInfo>("/system"),
  systemStatus: () => req<SystemStatus>("/system/status"),
  setpointLog: (id: number) => req<{ at: string; parameter: string; old: number | null; new: number; readback: number | null; status: string; origin: string }[]>(`/experiments/${id}/setpoint-log`),
};

/** Columnar readings → series helper. */
export function col(r: Readings | undefined, name: string): [number, number | null][] {
  if (!r) return [];
  const it = r.columns.indexOf("t_h"), ic = r.columns.indexOf(name);
  return r.rows.map((row) => [row[it] as number, row[ic]]);
}

export interface Range { min: number; max: number; max_step: number }
export interface AppSettings {
  remote: { allow_remote_setpoints: boolean; app_url?: string; ranges: Record<"ph" | "temperature" | "stirrer", Range> };
  alerts: { out_of_limits_after_min: number; rearm_min: number; ph_tolerance: number; temp_tolerance: number;
    hold_min: number; silent_after_min: number; finished_fraction_pct: number; finished_hold_min: number;
    acid_drop_ph: number; exp_rise_ratio: number; exp_min_rate_ml_h: number; exp_end_drop_pct: number };
  notifications: { channel: "none" | "ntfy" | "telegram"; ntfy_server: string; ntfy_topic: string; ntfy_token: string;
    telegram_token: string; telegram_chat_id: string; rules: Record<string, boolean> };
  backup: { enabled: boolean; destination: string; every_h: number; keep: number; on_end_of_production: boolean; csv_per_experiment: boolean;
    archive_destination: string; archive_format: "xlsx" | "zip"; archive_on_end: boolean };
  loops: { allowed: Record<string, string[]>; allow_remote: boolean };
}
export interface SwitchLoop extends LoopInfo { allowed: boolean; start_refused: string | null; also_switches: string[] }
export interface CountersState { reachable: boolean; counters: { key: string; label: string; value: number | null }[] }
export interface ChangeItem { at: string; parameter: string; old: number | null; new: number; readback: number | null; status: string; origin: string; author: string; experiment_id?: number | null }
export interface ReactorActivity { events: EventItem[]; changes: ChangeItem[] }
export interface LoopsState { reachable: boolean; message?: string; allowed: string[]; loops: SwitchLoop[] }
export interface BackupStatus { enabled: boolean; destination: string; last_ok: string | null; last_file: string | null;
  last_error: string | null; last_attempt: string | null; db_bytes: number | null; backups_present: number; newest_backup: string | null }
export interface Citation { title: string; version: string; year: number; url: string; doi: string | null; version_doi?: string | null; concept_doi?: string | null; license: string; please_cite: string; reference: string; bibtex: string }
export interface SystemInfo { version: string; citation: Citation; branch?: string | null; commit?: string | null; client_local: boolean; data_dir: string; sampling_interval_s: number; experiments: number;
  reactors: { reactor_id: string; driver: string; address: string; online: boolean; capabilities: Record<string, boolean> }[] }
export interface SystemStatus {
  server: { host: string; started_at: string; uptime_s: number; version: string };
  remote: { state: "available" | "not_available" | "unknown"; name?: string; ips?: string[]; devices_online?: number; backend_state?: string; detail?: string };
}
