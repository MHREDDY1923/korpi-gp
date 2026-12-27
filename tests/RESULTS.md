# Test results

Run 2026-12-27 17:14. 191 passed, 3 failed.

| Result | Suite | Test | Measured | Expected |
|---|---|---|---|---|
| PASS | aero | downforce grows with speed squared | 4.84 times at double speed | 3.4 to 5 |
| PASS | aero | downforce at 288 km/h | 2.98 times the car's weight | 1.6 to 3.4 |
| PASS | aero | suspension sinks under downforce | 40 to 18 mm front |
| PASS | aero | floor works better low, then stalls | 1.00 standing, 1.61 low, 0.74 stalled |
| PASS | aero | map reads 1 at standing height | 1.002 |
| PASS | aero | wing setting trades drag for downforce | low 15.4 kN, high 18.8 kN |
| PASS | aero | DRS cuts drag and moves balance forward | drag -19%, front share 43% to 54% |
| PASS | aero | wake cuts drag, and front downforce most | front wing 73%, rear wing 92%, front share 43.3% to 39.8% |
| PASS | aero | hot, high air makes less downforce | 67% at 2,200 m and 35 C |
| PASS | aero | a broken front wing loses front grip | front share 17% |
| PASS | aero | wake fades with distance and offset | 8 m 0.83, 30 m 0.42, 70 m 0.13, 2.5 m aside 0.02 |
| PASS | engine | engine modes change power | 276 / 274 / 264 / 259 km/h after 7 s |
| PASS | engine | fuel saving saves fuel | 0.210 / 0.196 / 0.164 kg |
| PASS | engine | protection mode runs cooler | 87.2 / 100.5 / 106.7 C |
| PASS | engine | temperature settles in a healthy range | 84 C coolant, 101 C oil |
| PASS | engine | sitting in dirty air runs hotter | 89 against 84 C |
| PASS | engine | an overheated engine loses power | 231 against 274 km/h |
| PASS | engine | and is damaged if you ignore it | 62% |
| PASS | engine | worn-out brakes stop later | 67 to 79 m |
| PASS | eras | the classic car revs far higher | 19090 against 12075 rpm |
| PASS | eras | the classic car has no battery and no moving wings | battery use 0 J |
| PASS | eras | next-gen motor is about three times stronger | 120 against 350 kW |
| PASS | eras | its motor fades at speed unless you use overtake | 252 km/h 350, 331 km/h 116, with overtake 350 kW |
| PASS | eras | straight mode flattens both wings | front 58%, rear 45%, drag 70% |
| PASS | eras | balance stays calmer than with DRS | 44% to 43% front |
| PASS | eras | wings close under braking | 1.00 to 0.00 |
| PASS | eras | rulebooks do not mix technologies | checked |
| PASS | eras | gap to the car ahead is timed | 0.97 s where 0.98 is right |
| PASS | power | battery power really accelerates the car | gain 17.9 m/s without, 20.8 with |
| PASS | power | an empty battery gives nothing | 17.9 m/s |
| PASS | power | energy is conserved | charge 0.340, accounted 0.340 |
| PASS | power | braking recovers energy | 0.79 MJ in, 1.43 MJ out |
| PASS | power | charge stays between 0 and 1 | 0.340 |
| PASS | power | fuel flow at full throttle | 103 kg an hour | 70 to 125 |
| PASS | power | a full tank makes it slower | 0-200 in 5.58 s light, 5.85 s full |
| PASS | power | no fuel, no power | slowing at 173 km/h |
| PASS | power | brake bias decides which axle locks | forward: front locks first, rearward: rear locks first |
| PASS | race | nine rivals finish a lap | 55.0 55.3 56.0 56.5 57.3 57.8 58.1 59.2 59.9 |
| PASS | race | they stay on or near the track | widest 6.5 m from the centre |
| PASS | race | they overtake each other | 19 position changes in 150 s |
| PASS | race | they feel each other's wake | strongest 0.93 |
| PASS | race | they spend and save battery | lowest charge 26% |
| PASS | race | the same seed gives exactly the same race | identical |
| PASS | race | another seed gives another race | different |
| PASS | reference classic | stands still | 0.001 m/s |
| PASS | reference classic | 0-100 km/h | 6.53 s | 5.5 to 7.5 |
| FAIL | reference classic | top speed | 186 km/h | 200 to 235 |
| PASS | reference classic | 200-0 km/h | 180 m | 140 to 185 |
| PASS | reference classic | cornering at 80 km/h | 0.96 g | 0.85 to 1.1 |
| PASS | reference classic | Simulation adds no hidden force | 0 Nm |
| PASS | reference classic | computer driver laps without hitting anything | 113.4 s, 0 hits |
| PASS | reference ev | stands still | 0.000 m/s |
| PASS | reference ev | 0-100 km/h | 2.83 s | 2 to 3.2 |
| PASS | reference ev | top speed | 273 km/h | 250 to 290 |
| PASS | reference ev | 200-0 km/h | 129 m | 105 to 145 |
| PASS | reference ev | cornering at 80 km/h | 1.10 g | 0.95 to 1.3 |
| PASS | reference ev | Simulation adds no hidden force | 0 Nm |
| PASS | reference ev | computer driver laps without hitting anything | 90.8 s, 0 hits |
| PASS | reference f1 | stands still | 0.005 m/s |
| PASS | reference f1 | 0-100 km/h | 3.13 s | 2.4 to 3.4 |
| PASS | reference f1 | top speed | 323 km/h | 315 to 350 |
| PASS | reference f1 | 200-0 km/h | 57 m | 52 to 72 |
| PASS | reference f1 | cornering at 80 km/h | 1.82 g | 1.6 to 2.5 |
| PASS | reference f1 | Simulation adds no hidden force | 0 Nm |
| PASS | reference f1 | computer driver laps without hitting anything | 64.6 s, 0 hits |
| PASS | reference f1x | stands still | 0.007 m/s |
| PASS | reference f1x | 0-100 km/h | 2.98 s | 2.4 to 3.3 |
| PASS | reference f1x | top speed | 329 km/h | 320 to 355 |
| PASS | reference f1x | 200-0 km/h | 54 m | 50 to 70 |
| PASS | reference f1x | cornering at 80 km/h | 1.89 g | 1.7 to 2.6 |
| PASS | reference f1x | Simulation adds no hidden force | 0 Nm |
| PASS | reference f1x | computer driver laps without hitting anything | 62.2 s, 0 hits |
| PASS | reference f2 | stands still | 0.002 m/s |
| PASS | reference f2 | 0-100 km/h | 3.13 s | 2.7 to 3.5 |
| PASS | reference f2 | top speed | 306 km/h | 290 to 335 |
| PASS | reference f2 | 200-0 km/h | 66 m | 65 to 90 |
| PASS | reference f2 | cornering at 80 km/h | 1.70 g | 1.5 to 2.2 |
| PASS | reference f2 | Simulation adds no hidden force | 0 Nm |
| PASS | reference f2 | computer driver laps without hitting anything | 71.0 s, 0 hits |
| PASS | reference f3 | stands still | 0.001 m/s |
| PASS | reference f3 | 0-100 km/h | 3.42 s | 2.8 to 3.8 |
| PASS | reference f3 | top speed | 255 km/h | 255 to 300 |
| PASS | reference f3 | 200-0 km/h | 74 m | 70 to 105 |
| PASS | reference f3 | cornering at 80 km/h | 1.57 g | 1.4 to 2.1 |
| PASS | reference f3 | Simulation adds no hidden force | 0 Nm |
| PASS | reference f3 | computer driver laps without hitting anything | 77.3 s, 0 hits |
| PASS | reference f4 | stands still | 0.000 m/s |
| PASS | reference f4 | 0-100 km/h | 3.88 s | 3 to 4.4 |
| FAIL | reference f4 | top speed | 224 km/h | 230 to 265 |
| PASS | reference f4 | 200-0 km/h | 87 m | 85 to 120 |
| PASS | reference f4 | cornering at 80 km/h | 1.50 g | 1.3 to 1.9 |
| PASS | reference f4 | Simulation adds no hidden force | 0 Nm |
| PASS | reference f4 | computer driver laps without hitting anything | 83.4 s, 0 hits |
| PASS | reference fc | stands still | 0.030 m/s |
| PASS | reference fc | 0-100 km/h | 3.35 s | 2.3 to 3.4 |
| PASS | reference fc | top speed | 340 km/h | 320 to 365 |
| PASS | reference fc | 200-0 km/h | 58 m | 55 to 78 |
| PASS | reference fc | cornering at 80 km/h | 1.72 g | 1.5 to 2.3 |
| PASS | reference fc | Simulation adds no hidden force | 0 Nm |
| PASS | reference fc | computer driver laps without hitting anything | 64.4 s, 0 hits |
| PASS | reference fn | stands still | 0.002 m/s |
| PASS | reference fn | 0-100 km/h | 2.98 s | 2.3 to 3.4 |
| PASS | reference fn | top speed | 327 km/h | 320 to 365 |
| PASS | reference fn | 200-0 km/h | 59 m | 52 to 76 |
| PASS | reference fn | cornering at 80 km/h | 1.79 g | 1.6 to 2.5 |
| PASS | reference fn | Simulation adds no hidden force | 0 Nm |
| PASS | reference fn | computer driver laps without hitting anything | 67.2 s, 0 hits |
| PASS | reference gt | stands still | 0.006 m/s |
| PASS | reference gt | 0-100 km/h | 3.70 s | 3 to 4 |
| FAIL | reference gt | top speed | 269 km/h | 270 to 300 |
| PASS | reference gt | 200-0 km/h | 104 m | 90 to 125 |
| PASS | reference gt | cornering at 80 km/h | 1.34 g | 1.2 to 1.7 |
| PASS | reference gt | Simulation adds no hidden force | 0 Nm |
| PASS | reference gt | computer driver laps without hitting anything | 84.1 s, 0 hits |
| PASS | reference proto | stands still | 0.028 m/s |
| PASS | reference proto | 0-100 km/h | 3.28 s | 2.8 to 3.6 |
| PASS | reference proto | top speed | 300 km/h | 295 to 335 |
| PASS | reference proto | 200-0 km/h | 73 m | 72 to 105 |
| PASS | reference proto | cornering at 80 km/h | 1.58 g | 1.4 to 2 |
| PASS | reference proto | Simulation adds no hidden force | 0 Nm |
| PASS | reference proto | computer driver laps without hitting anything | 75.4 s, 0 hits |
| PASS | reference rally | stands still | 0.028 m/s |
| PASS | reference rally | 0-100 km/h | 3.92 s | 3.2 to 4.4 |
| PASS | reference rally | top speed | 218 km/h | 200 to 235 |
| PASS | reference rally | 200-0 km/h | 118 m | 95 to 130 |
| PASS | reference rally | cornering at 80 km/h | 1.20 g | 1.05 to 1.4 |
| PASS | reference rally | Simulation adds no hidden force | 0 Nm |
| PASS | reference rally | computer driver laps without hitting anything | 94.1 s, 0 hits |
| PASS | reference touring | stands still | 0.007 m/s |
| PASS | reference touring | 0-100 km/h | 4.98 s | 4.2 to 5.6 |
| PASS | reference touring | top speed | 232 km/h | 220 to 260 |
| PASS | reference touring | 200-0 km/h | 119 m | 95 to 130 |
| PASS | reference touring | cornering at 80 km/h | 1.32 g | 1.15 to 1.5 |
| PASS | reference touring | Simulation adds no hidden force | 0 Nm |
| PASS | reference touring | computer driver laps without hitting anything | 92.7 s, 0 hits |
| PASS | reference v10 | stands still | 0.006 m/s |
| PASS | reference v10 | 0-100 km/h | 3.67 s | 2.9 to 3.9 |
| PASS | reference v10 | top speed | 308 km/h | 300 to 335 |
| PASS | reference v10 | 200-0 km/h | 126 m | 105 to 140 |
| PASS | reference v10 | cornering at 80 km/h | 1.12 g | 1 to 1.35 |
| PASS | reference v10 | Simulation adds no hidden force | 0 Nm |
| PASS | reference v10 | computer driver laps without hitting anything | 91.8 s, 0 hits |
| PASS | robust | a downshift does not lock the rear wheels | most slip 0.6% |
| PASS | robust | same inputs give the same result | 0 m apart |
| PASS | robust | 144 fps drives like 60 fps | 0.76 m after 4 s |
| PASS | robust | 30 fps drives like 60 fps | 0.96 m after 4 s |
| PASS | robust | random driving never breaks the numbers | 42 runs, 0 broken, fastest 218 km/h |
| PASS | robust | a frontal hit breaks the front wing | front 88%, rear 0% |
| PASS | robust | repair clears damage | cleared |
| PASS | setup 0 | Front wing changes front | 44.8% from lowest to highest |
| PASS | setup 0 | Rear ride height changes hr | 54.9% from lowest to highest |
| PASS | setup 0 | Front heave spring changes sink | -37.8% from lowest to highest |
| PASS | setup 0 | Rear anti-roll bar changes shareF | -11.4% from lowest to highest |
| PASS | setup 0 | Rebound damping changes ride | 6.6% from lowest to highest |
| PASS | setup 0 | Front toe, out is minus changes stF | -155.1% from lowest to highest |
| PASS | setup 0 | Rear tyre pressure changes pR | 26.1% from lowest to highest |
| PASS | setup 0 | Brake ducts changes discCool | -3.7% from lowest to highest |
| PASS | setup 0 | Locking off power changes diffOff | -49.1% from lowest to highest |
| PASS | setup 0 | f1 setup screen estimate is close to the simulation | top 343 against 334 km/h, fast corner 4.02 against 3.79 g |
| PASS | setup 0 | f1 more wing: slower, more grip | top -14 km/h, corner +0.36 g |
| PASS | setup 0 | fc setup screen estimate is close to the simulation | top 343 against 340 km/h, fast corner 3.69 against 3.47 g |
| PASS | setup 0 | fc more wing: slower, more grip | top -14 km/h, corner +0.32 g |
| PASS | setup 0 | proto setup screen estimate is close to the simulation | top 320 against 306 km/h, fast corner 2.94 against 2.79 g |
| PASS | setup 0 | proto more wing: slower, more grip | top -13 km/h, corner +0.16 g |
| PASS | setup 0 | every preset drives a clean lap | standard 64.5, fast 64.9, twisty 64.4, stable 64.5, sharp 64.6 |
| PASS | setup 0 | imported setups are checked | out-of-range values limited, unknown ones dropped |
| PASS | setup 1 | Rear wing changes rear | 43.0% from lowest to highest |
| PASS | setup 1 | Front springs changes sink | -57.0% from lowest to highest |
| PASS | setup 1 | Rear heave spring changes sinkR | -39.9% from lowest to highest |
| PASS | setup 1 | Slow compression damping changes rollRate | -8.4% from lowest to highest |
| PASS | setup 1 | Front camber changes camF | -70.3% from lowest to highest |
| PASS | setup 1 | Rear toe-in changes stR | -96.7% from lowest to highest |
| PASS | setup 1 | Brake balance changes brakeShare | 23.7% from lowest to highest |
| PASS | setup 1 | Differential preload changes diffIdle | -66.1% from lowest to highest |
| PASS | setup 1 | Final drive changes rpmTop | 18.7% from lowest to highest |
| PASS | setup 2 | Front ride height changes hf | 70.0% from lowest to highest |
| PASS | setup 2 | Rear springs changes sinkR | -49.1% from lowest to highest |
| PASS | setup 2 | Front anti-roll bar changes shareF | 8.2% from lowest to highest |
| PASS | setup 2 | Fast compression damping changes kerb | 4.8% from lowest to highest |
| PASS | setup 2 | Rear camber changes camR | -88.5% from lowest to highest |
| PASS | setup 2 | Front tyre pressure changes pF | 26.1% from lowest to highest |
| PASS | setup 2 | Brake pressure changes brakeG | 28.1% from lowest to highest |
| PASS | setup 2 | Locking on power changes diffOn | -92.6% from lowest to highest |
| PASS | setup 2 | Radiator opening changes cool | -18.7% from lowest to highest |
| PASS | tyres | soft grips more than medium, medium more than hard | 2.14 / 2.07 / 2.02 g |
| PASS | tyres | cold tyres have less grip | 1.39 g cold, 2.07 g warm |
| PASS | tyres | overheated tyres have less grip | 1.39 g |
| PASS | tyres | worn tyres have less grip | 1.39 g |
| PASS | tyres | graining costs grip | 1.87 g |
| PASS | tyres | soft wears fastest, hard slowest | 2.28% / 1.18% / 0.67% |
| PASS | tyres | smooth driving saves tyres | 0.36% against 1.18% |
| PASS | tyres | wet tyres win on standing water | slick 0.95, intermediate 1.56, wet 1.66 g |
| PASS | tyres | locking up leaves a flat spot | 73% |
| PASS | tyres | hot tyres rise in pressure | 0.912 to 1.049 |
