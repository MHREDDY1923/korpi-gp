# Project Apex status

| Phase | State |
|---|---|
| 1 Audit and foundation | Done: backups, test suite, bug fixes, geometry and culling work. The graphics freeze on Intel Iris Plus 655 is not proven fixed. |
| 2 Formula engineering | Mostly done: aero, wake, tyres, brakes, fuel, hybrid, damage. Also regulation eras, engine modes and temperatures, and a 27-slider setup screen; these are new and have not been raced in a browser yet. Missing: detailed suspension geometry. |
| 3 Race intelligence | Partly: weather, a service bay (no separate pit lane), flags and penalties, in `js/raceops.js`. |
| 4 Motorsport simulation | Partly: damage, a five-round career and telemetry. |
| 5 Visual and audio fidelity | Partly: crowd, stands, drivers, cars. |
| 6 to 8 | Not started. |

## Changelog
- Aerodynamic maps, separate wings and floor, floor strikes, wake field, dirty air for you and the AI.
- Tyre compounds, pressure, graining, blistering, punctures, wear rate setting.
- Hybrid battery with four modes and a boost button; fuel load and consumption; live brake bias.
- Damage in Simulation. Recover (R) repairs the car until pit stops exist.
- Rev-matched downshifts, stronger brakes on high-downforce cars.
- Far fewer triangles, and scenery hidden by the grandstands is skipped.

## Known limitations
- Formula Rookie, Lambo GT3 and Kaarna 68 fall short of their target top speeds, so three tests fail.
- Can still freeze Intel graphics. Close other game tabs first.
- Rain only falls in Driver Career and Strategy GP.
- The new race features have no automated tests yet.

## Controls
Arrows or WASD drive. F DRS. B battery boost. Z and X battery mode. [ and ] engine mode. Comma and full stop brake bias. E and Q gears, N neutral, left Shift clutch, I start engine. O physics overlay. C camera. R recover. Esc pause.
Gamepad: triggers and left stick, bumpers gears, X DRS, A handbrake, D-pad up and down battery mode, left and right brake bias, left stick click boost, Y camera, B recover, Start pause.

## Running
Open `korpi-gp.html`, or serve this folder and open `index.html`. Tests: `./tests/run.sh` (macOS, no installs); results go to `tests/RESULTS.md`.
