# BARF-PANI 3D Foundation (prototype)

A runnable starting foundation for the 3D BARF-PANI multiplayer game. It includes:
- React Three Fiber + Three.js 3D scene
- Eight map definitions and selectable arena theme
- Rapier ground, player capsule, obstacles and perimeter colliders
- Third-person follow camera and keyboard movement/jump
- Touch joystick and action buttons
- Procedural BARF/PANI placeholder mascot geometry and freeze shell
- Freeze burst visual component
- Socket.IO server foundation with 16-player room cap, role assignment, movement validation, freeze/rescue range checks and timed match result calculation

## Run
1. Install Node.js 20+.
2. Run `npm install`.
3. Terminal 1: `npm run server`
4. Terminal 2: `npm run dev`
5. Open the Vite URL shown in the terminal.

## Important implementation status
This is a **prototype foundation**, not a production-ready complete game. The mascot is placeholder geometry, not the final BARF/PANI character model. Replace it with your own Blender-authored, rigged GLB/GLTF models and animation clips. Environment models in this starter are placeholder geometry; each map needs authored terrain, scenery, nav/collision layout, lighting, and tested spawn points.

The Socket.IO sample demonstrates room and rule handling but is not yet secure authoritative game networking: movement is client-reported with basic plausibility checks, not server-simulated physics. Production should move movement/physics to a server-authoritative simulation, add authentication, rate limits, room ownership, reconnect handling, matchmaking, anti-cheat, persistence, Redis adapter, TLS, and load testing.

The client demo is not yet wired to render remote players or complete match state UI. Freeze/rescue server events exist as a foundation; production UI, target selection and remote interpolation still need implementation.

## Role rules
Current example assigns `ceil(playerCount * 0.3)` chasers (10 players => 3 chasers) and remaining players as runners. At match end, surviving runners win; if all runners are frozen, chasers win. Chaser score counts successful freezes. Your previously specified tie-break rules can be expanded in the results screen.

## Asset pipeline
Use Blender for original mascot rigs and modular environment props. Export GLB with optimized meshes, PBR textures, animation clips, and LOD variants. Do not use one giant mesh for each arena; build modular kits.
