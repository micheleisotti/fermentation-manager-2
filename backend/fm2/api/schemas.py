from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class NamedIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    molarity: Optional[float] = Field(default=None, gt=0, le=20)       # buffers only (mol/L)
    equivalents: Optional[float] = Field(default=None, gt=0, le=4)


class NamedOut(ORM):
    id: int
    name: str
    description: str
    archived: bool
    n_used: int = 0
    molarity: Optional[float] = None
    equivalents: Optional[float] = None


class VariableIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    unit: str = ""
    category: str


class VariableOut(ORM):
    id: int
    name: str
    unit: str
    category: str
    archived: bool = False
    n_measurements: int = 0


class VariablePatch(BaseModel):
    name: Optional[str] = None
    unit: Optional[str] = None
    category: Optional[str] = None
    archived: Optional[bool] = None


class NamedPatch(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    archived: Optional[bool] = None
    molarity: Optional[float] = Field(default=None, ge=0, le=20)      # 0 clears it
    equivalents: Optional[float] = Field(default=None, ge=0, le=4)


class EndIn(BaseModel):
    outcome: str = "completed"     # "completed" | "aborted"
    note: str = ""
    save_copy: Optional[bool] = None   # None = use Settings › Data and backup › archive_on_end


class LoopSwitchIn(BaseModel):
    loops: list[str]
    on: bool


class CounterResetIn(BaseModel):
    counters: list[str]


class StartIn(BaseModel):
    checklist: Optional[list[str]] = None   # pre-start checks the user ticked (logged in the Start event)


class ArchiveIn(BaseModel):
    format: Optional[str] = None       # xlsx | zip (default from settings)
    blocks: Optional[list[str]] = None
    resample_min: Optional[float] = None
    model: str = "gompertz"


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    ph_setpoint: Optional[float] = None
    temperature_setpoint: Optional[float] = None
    stirrer_setpoint: Optional[float] = None
    ph_control_mode: Optional[str] = None
    ph_pid: Optional[dict] = None
    ph_low_limit: Optional[float] = None
    ph_high_limit: Optional[float] = None
    temperature_low_limit: Optional[float] = None
    temperature_high_limit: Optional[float] = None
    temperature_control_mode: Optional[str] = None
    temperature_pid: Optional[dict] = None
    loop_assignments: Optional[dict] = None
    channel_params: Optional[dict] = None
    notes: str = ""
    author: str = ""


class ProfileOut(ORM):
    id: int
    name: str
    ph_setpoint: Optional[float]
    temperature_setpoint: Optional[float]
    stirrer_setpoint: Optional[float]
    ph_control_mode: Optional[str]
    ph_pid: Optional[dict]
    ph_low_limit: Optional[float] = None
    ph_high_limit: Optional[float] = None
    temperature_low_limit: Optional[float] = None
    temperature_high_limit: Optional[float] = None
    temperature_control_mode: Optional[str] = None
    temperature_pid: Optional[dict] = None
    loop_assignments: Optional[dict] = None
    channel_params: Optional[dict] = None
    notes: str
    updated_at: Optional[datetime] = None
    n_experiments: int = 0


class ExperimentIn(BaseModel):
    name: str = Field(min_length=1, max_length=300)
    reactor_id: str
    planned_date: Optional[str] = None
    strain: str = ""
    medium_id: Optional[int] = None
    buffer_id: Optional[int] = None
    buffer_volume_ml: Optional[float] = Field(default=None, gt=0, le=100000)
    working_volume_ml: Optional[float] = None
    profile_id: Optional[int] = None
    plan_params: Optional[dict] = None
    channels: Optional[list[str]] = None
    rules: Optional[list[dict]] = None
    notes: str = ""
    author: str = ""


class ExperimentPatch(BaseModel):
    name: Optional[str] = None
    planned_date: Optional[str] = None
    strain: Optional[str] = None
    medium_id: Optional[int] = None
    buffer_id: Optional[int] = None
    buffer_volume_ml: Optional[float] = Field(default=None, ge=0, le=100000)   # 0 clears it
    working_volume_ml: Optional[float] = None
    profile_id: Optional[int] = None
    plan_params: Optional[dict] = None
    reactor_id: Optional[str] = None
    channels: Optional[list[str]] = None
    rules: Optional[list[dict]] = None
    notes: Optional[str] = None
    archived: Optional[bool] = None


class ExperimentOut(ORM):
    id: int
    code: str
    name: str
    planned_date: Optional[str]
    strain: str
    medium_id: Optional[int]
    buffer_id: Optional[int]
    buffer_molarity: Optional[float] = None
    buffer_equivalents: Optional[float] = None
    buffer_volume_ml: Optional[float] = None
    working_volume_ml: Optional[float]
    reactor_id: str
    status: str
    profile_id: Optional[int]
    parallel_run_code: Optional[str] = None
    parallel_partner_codes: list[str] = []
    channels: Optional[list[str]] = None      # filled by _exp_out (default set when None)
    notes: str
    started_at: Optional[datetime]
    ended_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    archived: Optional[bool] = False
    end_note: Optional[str] = None
    author: str = ""
    n_sessions: int = 0
    plan_params: Optional[dict] = None
    profile_modified: bool = False   # plan values differ from the selected profile ("custom")
    profile_changed: bool = False    # the profile was edited after this plan was saved
    profile_name: Optional[str] = None   # current name of the linked profile (follows renames)
    plan_snapshot: Optional[dict] = None
    prepared_at: Optional[datetime] = None
    rules: Optional[list[dict]] = None
    rule_state: Optional[dict] = None
    copy: Optional[dict] = None   # result of the copy saved at End of experiment (path or error)


class ParallelIn(BaseModel):
    partner_id: int


class MeasurementIn(BaseModel):
    variable_id: int
    value: float
    sampled_at: Optional[datetime] = None   # default: now
    t_h: Optional[float] = None             # alternative to sampled_at: hours since Start (e.g. a frozen aliquot)
    unit: str = ""
    note: str = ""
    volume_taken_ml: Optional[float] = Field(default=None, ge=0, le=10000)
    author: str = ""


class MeasurementPatch(BaseModel):
    value: Optional[float] = None
    sampled_at: Optional[datetime] = None
    unit: Optional[str] = None
    note: Optional[str] = None
    author: str = ""


class MeasurementOut(ORM):
    id: int
    experiment_id: int
    variable_id: int
    variable_name: str
    sampled_at: datetime
    t_h: float
    value: float
    unit: str
    note: str
    author: str
    volume_taken_ml: Optional[float] = None


class LimitsIn(BaseModel):
    parameter: str                      # "ph" | "temperature"
    low: Optional[float] = None
    high: Optional[float] = None
    origin: str = "local"
    author: str = ""


class SetpointIn(BaseModel):
    parameter: str
    value: float
    origin: str = "local"
    author: str = ""


class EventOut(ORM):
    id: int
    experiment_id: Optional[int]
    reactor_id: str
    kind: str
    severity: str
    message: str
    t_h: Optional[float]
    at: datetime


class SessionIn(BaseModel):
    name: str
    members: dict[int, str]   # experiment_id -> condition label
    conditions: Optional[list[str]] = None   # ordered labels; default: order of first appearance in members
    fit_variable: str = "OD600"
    model: str = "gompertz"
    author: str = ""


class UserIn(BaseModel):
    name: str
    pin: Optional[str] = None


class UserPatch(BaseModel):
    name: Optional[str] = None
    pin: Optional[str] = None        # "" removes the PIN
    archived: Optional[bool] = None


class LoginIn(BaseModel):
    user_id: int
    pin: Optional[str] = None


class ReactorIn(BaseModel):
    name: Optional[str] = None
    driver: Optional[str] = "simulator"
    address: Optional[str] = ""
    interval_s: Optional[float] = None
    enabled: bool = False


class ReactorPatch(BaseModel):
    name: Optional[str] = None
    driver: Optional[str] = None
    address: Optional[str] = None
    interval_s: Optional[float] = None
    enabled: Optional[bool] = None
    confirm: bool = False


class ReactorTestIn(BaseModel):
    driver: Optional[str] = None
    address: Optional[str] = None


class RoleIn(BaseModel):
    role: str


class TemplateIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    data: Optional[dict] = None
    from_experiment_id: Optional[int] = None


class TemplatePatch(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    data: Optional[dict] = None
    archived: Optional[bool] = None


class AssignIn(BaseModel):
    loop: str
    actuator_id: int = Field(ge=0, le=63)
    side: int = Field(ge=-1, le=1)        # +1 below the setpoint, -1 above, 0 remove
    cascade: bool = False
