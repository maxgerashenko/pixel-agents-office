# Honeypot

Shows probes against a public app in the office: a counter on a house in the
sky village, a red label, and a fire that crosses the village's roofs.

![The village: off, on, an alarm, and the fire moving left](media/honeypot-demo.png)

![Village: grey while the honeypot is off, lit while it runs, on fire after an alarm](media/honeypot-village.gif)

## What it watches

Two sources feed one tally (`server/src/honeypotTracker.ts`):

| Source           | What counts as a hit                                                                                                      | How to turn it on                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Decoy server** | Any request. Nothing real is behind it, so every request is a probe. It answers 404 to everything and never reads a body. | `PIXEL_AGENTS_HONEYPOT_PORT=<port>` in the office's environment. It listens on 127.0.0.1 only; point a tunnel hostname at the port to make it public. |
| **The real app** | A request the app's own guard refused.                                                                                    | The app posts each refusal to `POST /api/honeypot` on the office (below).                                                                             |

## Hit or alarm

Every hit moves the counter in the label and goes to the log. Only an **alarm**
sets the village on fire:

- a report the app marked `targeted` (it aimed at something real: a dev
  surface, a wrong owner key), or
- 5 hits from one source inside 60 seconds (`HONEYPOT_ALARM_HITS`,
  `HONEYPOT_ALARM_WINDOW_MS`).

A lone scanner request is the internet's background noise. Burning for each one
would teach you to ignore the fire.

## What the office shows

- **Windows.** Lit while the decoy listens, and now and then someone walks past
  one. All grey: the honeypot is off.
- **Counter.** The rightmost house shows the number of alarms, `000` to `999`,
  since the office started.
- **Label.** Hidden by default: tick **Show Honeypot Status** in Settings to see it (saved on the
  office, standalone only). Even then, nothing until the first hit. Plain hits: a dim `HONEYPOT · N hits`.
  An alarm: red, blinking `HONEYPOT ATTACK` with the request that raised it.
- **Fire.** After an alarm it starts on the rightmost roof and moves one roof
  left every 3 seconds, the next roof lighting while the last dies down: 10
  roofs, 30 seconds.

## Log

Every hit is appended to `~/.pixel-agents/honeypot.log`, one JSON object per
line: `at`, `method`, `path`, `source`, `origin` (`decoy` or `app`), `alarm`.
Past 1 MB the file becomes `honeypot.log.1`. The counters themselves start at
zero when the office restarts.

## Reporting from an app

```
POST http://127.0.0.1:<office port>/api/honeypot
Authorization: Bearer <token from ~/.pixel-agents/server.json>
Content-Type: application/json

{ "method": "GET", "path": "/docs", "source": "203.0.113.9", "targeted": true }
```

`path` and `source` are required strings; `targeted` defaults to false. The
token is the same one the hook scripts use, so only a process on this machine
can raise an alarm. Fields are stripped of control characters and cut to 120
characters before they are shown or logged.

## Turning it on

The honeypot and the GitHub board sync both run inside the office process and
are switched as one set:

```bash
scripts/office.sh services          # what is on
scripts/office.sh services on       # board sync + honeypot (decoy on 127.0.0.1:3101)
scripts/office.sh services off
```

`on` and `off` write the switches into the launchd job and reload it, which
restarts the office (it backs up first). See
[office-control-rules.md](office-control-rules.md).
