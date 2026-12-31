# Korpi GP

A Formula-style racing game that runs in the browser. Plain JavaScript and WebGL 2, with no dependencies and no build step.

## Play

- **One file:** download `korpi-gp.html` and open it.
- **From source:** run `python3 -m http.server` in this folder, then open http://localhost:8000.
- **GitHub Pages:** in the repository, open Settings, then Pages. Choose "Deploy from a branch", `main` and `/ (root)`.

Needs a browser with WebGL 2. It starts in light graphics. For more detail, open Effects and settings and change Quality, then reload. If a higher setting stops it from starting, add `?safe=1` to the address to force light graphics.

> **Warning:** the game can freeze or reset the graphics on some Intel Macs (seen on Iris Plus 655). Light graphics should lower the risk, but this is not proven. Save your work and keep only one copy open.

## What's in it

- Modes: Driver Career, Strategy GP, Grand Prix, Obstacle race, Knockout, Time trial
- Changing weather, a service bay for tyres and repairs, penalties, and a telemetry lab with CSV export
- AI drivers, a garage of cars to buy, and a camera in the driver's seat
- Handling: Arcade, Sport or Simulation, with physical tyres, suspension, aerodynamics and drivetrain
- Car setup screen, tyre compounds, fuel, hybrid battery, engine modes, DRS and damage

## Controls

| Key | Action |
|---|---|
| Arrows or WASD | Drive |
| Space | Handbrake |
| F | DRS |
| B | Battery boost |
| Z, X | Battery mode |
| [ and ] | Engine mode |
| Comma, full stop | Brake bias |
| E, Q, N | Gear up, gear down, neutral |
| Left Shift, I | Clutch, start engine |
| K, T | Call a service stop, change the next tyre |
| C, R, O, M | Camera, recover, physics overlay, sound |
| Esc | Pause |

Gamepads work too.

## Development

- `js/` is the source. Scripts load in the order listed in `index.html`.
- `python3 tools/bundle.py` rebuilds `korpi-gp.html`. Run it after changing the source.
- `./tests/run.sh` runs the tests (macOS only) and writes `tests/RESULTS.md`.
- `docs/STATUS.md` lists what is finished, missing and broken. `docs/PHYSICS.md` explains the driving model.
