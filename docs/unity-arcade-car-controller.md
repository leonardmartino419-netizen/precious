# Unity arcade car controller

`Assets/Scripts/ArcadeCarController.cs` is a self-contained arcade vehicle controller for a 3D mobile racer (Asphalt Nitro-style): nitro boost with a camera FOV kick, brake/handbrake drifting, and air control for jumps and spins.

It is independent of the Drift GP browser game in this repo; the two projects share no code. No existing files were modified to add it.

## Setup (Unity 2022 LTS or newer)

1. Create a `URP 3D` project (or any 3D project).
2. Create a car GameObject with a `Rigidbody` and a `BoxCollider` (or sphere collider).
3. Add the `ArcadeCarController` script to the car. Let Unity generate the `.meta` file.
4. Optional: assign a chase camera to **Follow Camera** for the speed/nitro FOV effect.
5. Make sure the track's layer is included in **Ground Mask** (defaults to everything).

## Controls

| Action | Keyboard | Mobile / UI |
| --- | --- | --- |
| Throttle / brake / reverse | W/S or Up/Down | `Vertical` input axis |
| Steer | A/D or Left/Right | `Horizontal` input axis |
| Nitro | Left Shift | set `NitroHeld` |
| Handbrake / drift | Space | set `HandbrakeHeld` |

Drift by tapping brake while steering at speed, or hold the handbrake. Drifting refills nitro faster, and nitro widens the camera FOV for a speed rush. When nitro runs out, speed bleeds back smoothly to the normal top end instead of clipping.

`NitroNormalized`, `IsDrifting`, `IsBoosting`, and `ForwardSpeed` are exposed as properties for HUD/UI wiring.

## Tuning

All key values are serialized fields with tooltips in the Inspector: top speed, acceleration, braking, steering falloff, ground/drift grip, nitro capacity/drain/regen, air spin/flip torque, and FOV bonuses.
