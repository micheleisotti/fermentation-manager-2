# Fermentation Manager 2 – Manual

Version 2.3.2 · Michele Isotti

## 1. What Fermentation Manager 2 is

Fermentation Manager 2 (FM2) monitors, records and analyses fermentations on bioreactors whose controllers are connected on the local network (in version 2.3.2, Applikon ez2-Control controllers only). The controller regulates; FM2 reads, records, alerts and sends only authorised commands.

**Structure**

- **Windows service (`fm2`)** on the PC connected to the bioreactors: talks to the controllers, runs logic, alarms and analyses.
- **Database** (SQLite) on the same PC: all the data stay there.
- **Web interface**: opened in the PC's browser (`http://localhost:8000`) or remotely through a VPN (Tailscale). Every device only shows the interface: calculations and commands always run on the PC.

**The physical controller always has priority.** Any value written by FM2 can be changed on the display. If someone is signed in on the controller's display or web interface, FM2 cannot write until they log out. FM2 always reads; it writes only the planned commands (setpoints, limits, loops, profiles, actuator assignment, manual pumps) and reads every value back to check it.

**User levels**

| Level | What it can do |
| --- | --- |
| Administrator | Everything, including users, bioreactors, notifications, remote access and actuator assignment |
| Operator | Plan and run experiments, commands to the controller, analyses; not the system settings |
| Observer/Guest | View only: monitoring, experiments, analyses; no commands |

The first Administrator can only be created on the lab PC.

## 2. Setup and first steps

1. On the lab PC, open FM2 and sign in as **Guest**.
2. **Settings › Users**: create your user with a PIN (4–8 digits). The first user created on the PC can become Administrator.
3. **Settings › Bioreactors & probes**: add each bioreactor with a name (e.g. R1-sx), the controller's IP address, the driver (in version 2.3.2 only **ez2-Control** is available) and the sampling interval. Use **Test connection** to check. A simulator driver is also available: it creates a virtual bioreactor with made-up data, to try the software without real experiments running.

The Home screen shows the configured bioreactors in real time, with live data, idle or with an experiment running.\
The latest experiments are listed below.

**Side bar** (at the bottom on phones): the sections Home, Experiments, Analysis, Library, Settings; the status of the bioreactors (a click opens the controller page); notifications; the signed-in user, where you switch user.

**Simulator**: a driver that imitates a controller. Add a bioreactor with the Simulator driver to explore every function without an experiment or a real bioreactor.

## 3. Key terms

| Term | Meaning |
| --- | --- |
| Probe | Sensor that measures a value: pH, temperature, dO2, level |
| Actuator | Controller output: pump, valve, stirrer |
| Channel | Named after the probe; includes the probe and the assigned actuators (e.g. pH → Alkali and Addition 2) |
| Loop | Automatic control of a channel, run by the controller with an algorithm (e.g. PID): compares value and setpoint and drives the actuators |
| Setpoint | Target value of the channel |
| Process limits | Process and alarm limits: outside them FM2 alerts |
| Profile | Saved set of setpoints, limits, control modes and PID parameters, to be loaded on the controller |
| Rule | Action run by FM2 (not by the controller) during the fermentation: a pulse of a free pump or a setpoint change; it stops if the PC is not connected |
| Experiment | One run on one bioreactor, with data, events, samplings and notes |
| Event | Every recorded action or change (commands, alarms, resets), with author and time |

## 4. Controller

The controller page always opens from the bioreactor's status in the side bar (or from its card on Home, when there is no experiment). It shows:

- **live values** of all channels and trends of the last 3 hours (not saved);
- **Channels**: for each channel the probe, the assigned actuators and the loop state; below, the free actuators and those not installed;
- **Edit** on a value: setpoint and process limits;
- **Loops**: switching loops on and off; **Reset counters**: resets the dosing counters, one by one;
- **Manual pumps**: prime and manual activation by holding the button (see 5.2).

**Loop and PID.** The loop is run by the controller: it compares the probe value with the setpoint and drives the actuators. The algorithm (PID, Adaptive…) and its parameters are in the profile. FM2 does not regulate: it sets the parameters and describes how the controller regulated.

**Edit actuators** assigns or frees an actuator in a channel (e.g. removing Addition 2 from pH to use it in a rule). Only an **Administrator** can do it, with the loop off and no fermentation running. Gas valves (N2, air) are shown but **gas management is not supported yet**.

**Profiles.** A profile saves setpoints, process limits, control modes and loop parameters (pH, temperature) and the dO2 and stirrer values. It is chosen in planning and loaded on the controller with **Check and load**: FM2 writes the values, reads them back and reports any difference with what is on the controller.

**Note: calibrations, interlocks and actuator settings stay on the display of the physical controller.**

## 5. Experiments

An experiment goes through five stages: **Planned → Preparing → Fermenting → Completed → analysed**. It is created with **New** and followed from the same page, with the Planning, Fermentation and Analysis tabs at the top.

### 5.1 Planning

- **General**: name, strain, bioreactor, notes. The experiment name is required.
- **Medium and buffer**: medium and buffer from the Library, working volume and available buffer volume.
- **Control**: the channels to use (only those will appear during the run) and the profile. The profile is chosen before creating the plan; its values can be adjusted and saved as a new profile.
- **Rules**: actions FM2 runs by itself during the fermentation (see 5.5).
- **Parallel run**: creates or links the partner experiment on the other bioreactor, for runs carried out together.

Order: fill in → **Create plan** → **Check and load to controller** (writes the profile and reads it back; it can also be done later, while preparing) → **Go to fermentation**.

A plan can be saved as a template to reuse it.

### 5.2 Preparing

The live page is open, monitoring and alerts are on, but the run is not recorded yet.

From this page you can load the profile, switch on the loops, reset the counters, use the manual pumps (prime to fill the tubing, activation while holding the button) and look at the trends of the last 3 hours. **Start experiment** after inoculation sets t = 0.

Manual pumps stop as soon as the button is released, if the connection drops, and in any case after 60 s.

Priming is counted in the counter's total, so reset the counters before inoculation.

### 5.3 Fermenting

FM2 records every reading at the set interval (default 5 s) together with the state of each loop. Tabs:

- **Trends**: chart of the channels with setpoints, limits and events; the partner experiment can be overlaid;
- **Buffering**: cumulative volume and dosing rate of base and acid;
- **Gas**: in place, but gas management is not supported yet;
- **Sampling**: entry of samplings and manual variables (OD, HPLC…), also after the end of the run.

**Detected phases**: FM2 recognises the start of acidification (pH 0.25 below its starting value), the exponential phase and its end (from the base dosing rate) and the probable end of the fermentation. They appear as "Detected" events on the charts, as notifications and as values in the analysis; the thresholds are in Settings › Notifications.

Tapping a value changes setpoint and limits; loops, counters and manual pumps are handled from the panel. **End experiment** stops recording. Every command goes to the events with author and time.

### 5.4 Experiment analysis

Shows the data and charts of the single experiment: channels over time, buffer dosing, manual variables with the growth models, estimated end. For each loop it shows how close the value stayed to the setpoint (mean, offset, time within tolerance) and hints on the PID parameters. Data are exported as XLSX or CSV and figures as PNG, SVG or PDF.

### 5.5 Rules

A rule is an action FM2 runs by itself while the experiment is fermenting. It is set in planning: **when** (at a detected event, at a time from the start, when a probe crosses a value) and **what** (a setpoint change, or a pulse of a pump not used by a loop).

- Example: at "Fermentation probably finished", temperature setpoint → 4 °C.
- A setpoint change is applied only if it is within the process limits set on the controller at that moment; otherwise FM2 sends a notification and does not change it.
- A pulse lasts at most 30 s and the rule stops at the maximum volume set; the volume is read from the pump's counter.

**Warning**: the controller does not switch off a pump started by FM2 by itself. If the lab PC freezes or loses the bioreactors' network during a pulse, the pump keeps running until it is stopped on the display. If FM2 cannot switch it off, it sends an alarm.

## 6. Analysis

An **analysis session** brings together several completed experiments.\
You select the experiments and give each one a condition (e.g. wild type, mutant; replicates of the same condition).

- mean curves ± standard deviation per condition, over the times common to the replicates;
- fitting of growth models (modified Gompertz, logistic, Baranyi-Roberts) and kinetic parameters;
- comparison of parameters: Welch's t-test for 2 conditions, one-way ANOVA with Tukey HSD for 3 or more;
- export of the data as XLSX and of the figures.

With fewer than 2 replicates per condition no standard deviations or tests are computed. The analysis code is public and citable (Settings › How to cite).

## 7. Library

Reusable items, created here or directly while planning:

- **Media**: culture media;
- **Buffers / base**: dosing buffers, with molarity (to get the amounts in moles too);
- **Controller profiles**: control profiles (section 4);
- **Manual variables**: variables measured by hand (OD, HPLC…) with unit and category (biomass, substrate, product, other), which decides how they enter the calculations;
- **Templates**: saved experiment plans, to start again from a known setup.

Items used by an experiment cannot be deleted: they are archived.

## 8. Remote access and notifications

The interface can also be used from a phone or another computer, through the Tailscale VPN:

1. install Tailscale and create an account;
2. ask whoever manages the lab's Tailscale network to share the PC with you;
3. open FM2 from the QR code or the address in **Settings › Remote access**; from the browser it can be installed as an app.

Some settings (remote access, backup, loop control) can be changed only on the lab PC; remote commands are allowed only if enabled there. Every change, local or remote, is recorded in the events with author and time.

**Notifications** (Settings › Notifications): alarms, values out of limits, controller not responding, detected phases, fermentation probably finished, rules. They arrive as app notifications (push, to be turned on on each device) and/or through Telegram or ntfy.

**When the connection is missing**: "Controller not responding" means the lab PC is on but cannot reach the bioreactor (switch, cable or controller off). If instead the remote device cannot reach the PC, the problem may be its connection or the PC itself: from a remote device the two cannot be told apart. The controllers keep regulating on their own in any case.
