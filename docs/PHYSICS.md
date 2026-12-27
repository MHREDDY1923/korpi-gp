# Physics architecture

Code: `js/dynamics.js` (car), `js/systems.js` (shared models), `js/car.js` (rigid body, contacts, Arcade), `js/rivals.js` (AI cars).

- **Time step.** Fixed: body at 240 Hz; wheels, tyres, clutch and engine at 960 Hz. Rendering rate does not change the result beyond small timing differences (tested at 30, 60 and 144 fps).
- **Profiles.** Arcade steers with a yaw controller. Sport and Simulation share one physical car. Sport adds a stability torque that only opposes slides. Simulation adds none, which a test checks.
- **Aerodynamics.** Front wing, rear wing and floor are separate forces applied at their own positions. The floor reads a 25 x 25 table of front and rear ride height with bilinear interpolation, including choking and diffuser stall, and responds with a 28 ms lag. Air density follows temperature and altitude. Yaw, steering, wing setting, DRS, wake and damage all modify the forces. The plank touches the road when ride height runs out. This is a calibrated model, not CFD.
- **Wake.** Each car records its lateral position, time and speed at every metre of track. A following car samples that at its front wing and at its floor, so lateral offset, distance and speed matter, and moving aside recovers clean air.
- **Tyres.** Per wheel: surface and carcass temperature, pressure, wear, graining, blistering, flat spots, puncture, slip ratio and slip angle with relaxation length, load sensitivity, camber thrust, one combined friction limit. Five compounds.
- **Hybrid.** `f1`, `f1x` and `proto` have a motor, battery, conversion losses, battery temperature and charge limits. Regeneration replaces part of the rear friction braking. A test checks that energy in, energy out and charge agree.
- **Fuel.** Burned from engine power and efficiency. Its mass is part of the car's mass. An empty tank cuts the engine.

## Simplifications
Braking and steering geometry are lumped, not a full wishbone or pushrod model. Fuel mass does not move the centre of gravity. AI cars follow a kinematic model with the same grip, power, wake and battery budget, but do not run the full tyre model. Reference figures in the tests are typical published ranges for each kind of car, not measurements of a specific one.
