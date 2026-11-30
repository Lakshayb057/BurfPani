# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)
# BARF-PANI
### Real-Time Multiplayer 2D Arena Game

**Document Version:** 1.0  
**Project Type:** Multiplayer Web Game  
**Document Status:** Initial Development Specification  
**Platform:** Web Browser (Desktop and Mobile Browser)  
**Game Genre:** Multiplayer Party / Chase / Survival  
**Maximum Players per Room:** 16  
**Development Approach:** Web-first, modular architecture

---

# 1. Introduction

## 1.1 Purpose

This Software Requirements Specification defines the functional and non-functional requirements, gameplay mechanics, system architecture, user interfaces, database requirements, multiplayer communication protocols, and development constraints for BARF-PANI.

BARF-PANI is a real-time multiplayer 2D arena game inspired by the traditional North Indian outdoor game of Barf-Pani.

The game allows multiple players to join public or private rooms and compete in timed matches. Players are automatically divided into two teams:

- **BARF Team:** Chasers who attempt to freeze other players.
- **PANI Team:** Runners who escape from chasers and rescue frozen teammates.

The objective is to deliver an engaging, responsive, and competitive multiplayer experience through a web browser.

## 1.2 Product Vision

To transform the traditional North Indian Barf-Pani game into a modern multiplayer gaming experience where friends can create rooms, invite others, compete in arenas, customize characters, and enjoy real-time gameplay.

## 1.3 Project Objectives

1. Develop a real-time multiplayer 2D arena game.
2. Implement the traditional freeze-and-rescue gameplay mechanics.
3. Support up to 16 players in a single room.
4. Provide public matchmaking and private room creation.
5. Introduce two unique character mascots.
6. Allow players to customize mascot colors.
7. Implement multiple arena maps.
8. Provide competitive scoring and match statistics.
9. Support desktop and mobile web browsers.
10. Design the system so that a future mobile application can reuse the game backend.

## 1.4 Scope

### In Scope

- Player registration and guest access.
- Player profiles.
- Character customization.
- Public matchmaking.
- Private multiplayer rooms.
- Room codes and invitations.
- Team allocation.
- Real-time player movement.
- Collision detection.
- Freeze and rescue mechanics.
- Match timers.
- Team victory calculations.
- Individual chaser leaderboards.
- Multiple maps.
- Match history and statistics.
- Responsive browser controls.
- Audio and visual effects.
- Basic anti-cheat mechanisms.

### Out of Scope for Initial Release

- Native Android application.
- Native iOS application.
- Voice chat.
- Weapons and combat systems.
- Complex character inventories.
- Paid skins and in-game purchases.
- Ranked competitive matchmaking.
- Spectator tournaments.
- Advanced social networking.

These features may be considered in future versions.

---

# 2. Overall System Description

## 2.1 Product Perspective

BARF-PANI will operate as a client-server multiplayer application.

The game client handles rendering, player input, animations, menus, and visual effects.

The game server controls authoritative gameplay, including:

- Player movement validation.
- Team allocation.
- Collision detection.
- Freeze and rescue operations.
- Match timing.
- Score calculation.
- Victory determination.

The database stores persistent user and match information.

## 2.2 Proposed Technology Stack

| Component | Technology |
|---|---|
| Frontend | React |
| Game Engine | Phaser 3 |
| Programming Language | TypeScript |
| UI Styling | Tailwind CSS |
| Backend | Node.js |
| Backend Framework | Express.js |
| Multiplayer Communication | Socket.IO |
| Database | MongoDB |
| Live State / Cache | Redis |
| API Validation | Zod |
| Authentication | Secure session / JWT |
| Testing | Vitest, Playwright |
| Containerization | Docker |
| Version Control | Git and GitHub |

### Technology Responsibilities

**React**
- Home page.
- Authentication.
- Player profile.
- Game lobby.
- Room creation.
- Game settings.
- Match results.

**Phaser 3**
- 2D arena rendering.
- Character sprites.
- Animations.
- Map rendering.
- Camera movement.
- Visual effects.
- Local input handling.

**Node.js and Socket.IO**
- Multiplayer connections.
- Room management.
- Real-time communication.
- Match management.
- Game state synchronization.

**MongoDB**
- User accounts.
- Player profiles.
- Match history.
- Player statistics.
- Map metadata.
- Persistent game configuration.

**Redis**
- Active room state.
- Temporary matchmaking information.
- Distributed coordination when multiple game servers are introduced.

---

# 3. Game Concept and Gameplay Rules

## 3.1 Basic Gameplay

BARF-PANI is a team-based multiplayer chasing and survival game.

Players join an arena and are divided into BARF and PANI teams.

The BARF team attempts to freeze every PANI player.

The PANI team attempts to survive until the match timer expires while rescuing frozen teammates.

## 3.2 Team Definitions

### BARF Team – Chasers

Responsibilities:

- Chase active PANI players.
- Freeze runners through player contact.
- Accumulate successful freeze scores.
- Coordinate with other chasers.
- Win by freezing all runners simultaneously.

### PANI Team – Runners

Responsibilities:

- Escape from chasers.
- Avoid being frozen.
- Rescue frozen teammates.
- Survive until the match timer expires.

## 3.3 Player Allocation

The system automatically selects chasers according to the number of players.

The initial target allocation is approximately 30%.

**Proposed allocation formula:**

Chasers = max(1, round(total players × 0.30))

Runners = Total Players − Chasers.

| Players | Chasers | Runners |
|---:|---:|---:|
| 4 | 1 | 3 |
| 5 | 2 | 3 |
| 6 | 2 | 4 |
| 8 | 2 | 6 |
| 10 | 3 | 7 |
| 12 | 4 | 8 |
| 14 | 4 | 10 |
| 16 | 5 | 11 |

The allocation formula must be configurable by the game administrator.

The server must perform team allocation after the room is locked for match preparation.

## 3.4 Match Duration

Each match must have a fixed duration.

**Initial proposed default: 180 seconds (3 minutes).**

The following values must be configurable:

- Match duration.
- Lobby countdown.
- Maximum room capacity.
- Chaser percentage.
- Map selection.
- Post-match result duration.

The game server must be responsible for the official match timer.

The client must never independently determine whether the match has ended.

## 3.5 Match Starting Conditions

A match can begin when:

1. At least four eligible players are present.
2. The room has not exceeded its maximum capacity.
3. The room is in the waiting state.
4. The host or matchmaking system initiates the match.
5. Team allocation succeeds.
6. All players have valid spawn positions.

The game then begins with a countdown.

## 3.6 Freeze Mechanics

When a BARF player touches an active PANI player:

1. The server validates the collision.
2. The server verifies both players' states.
3. The PANI player transitions to FROZEN.
4. Their movement is disabled.
5. A freeze event is recorded.
6. The responsible chaser receives freeze credit.
7. The game broadcasts the updated state.

Frozen players must remain visible in the arena.

## 3.7 Rescue Mechanics

PANI players can rescue frozen teammates.

Rescue conditions:

- The rescuer must belong to the PANI team.
- The rescuer must be in the RUNNING state.
- The target must be in the FROZEN state.
- Both players must be within the configured contact range.
- The match must still be active.

When rescue is successful:

1. The frozen player becomes active.
2. Movement is enabled again.
3. A rescue event is recorded.
4. The rescuer receives rescue credit.
5. The server broadcasts the rescue event.

A frozen player cannot rescue another frozen player.

## 3.8 Player States

The game must support the following player states:

| State | Description |
|---|---|
| WAITING | Player is in the lobby |
| READY | Player is ready to play |
| RUNNING | Active PANI player |
| CHASER | Active BARF player |
| FROZEN | PANI player who has been iced |
| DISCONNECTED | Player has temporarily lost connection |
| FINISHED | Player's match participation has ended |

The server must validate every state transition.

## 3.9 Match Victory Conditions

### Condition A: Timer expires

If the timer reaches zero and at least one eligible PANI player is not frozen:

**PANI TEAM WINS.**

All PANI players who are unfrozen at the official match-ending snapshot are declared survivors and individual winners.

The BARF team loses the team match.

### Condition B: All runners are frozen

If every eligible PANI player becomes frozen simultaneously before the timer expires:

**BARF TEAM WINS.**

The match ends immediately.

The server must not wait for the timer to expire.

### Condition C: Rescued players

A previously frozen player who has been successfully rescued counts as active.

If that player remains unfrozen when the timer expires, they qualify as a survivor.

### Condition D: Disconnections

Disconnected players receive a configurable reconnection grace period.

If they fail to reconnect:

- Their participation is marked as disconnected.
- They are not counted as surviving PANI players.
- They do not receive additional gameplay scores.
- Their recorded match events remain preserved.

If no eligible PANI players remain, BARF wins.

## 3.10 Individual Chaser Ranking

In addition to team victory, the game must identify the best-performing chaser.

The chaser with the highest number of successful unique freezes receives the MVP CHASER title.

Recommended initial scoring policy:

- Each chaser receives credit for a runner they successfully freeze.
- Repeatedly freezing the same runner after rescue does not increase that chaser's unique-freeze count.
- Freeze attribution is maintained in the match event history.
- A rescued runner can still be counted by a different chaser if that chaser successfully freezes them.

The exact duplicate-freeze policy should remain configurable.

### Example

| Chaser | Unique freezes | Position |
|---|---:|---|
| Chaser A | 4 | 1 |
| Chaser B | 2 | 2 |
| Chaser C | 1 | 3 |

Chaser A receives MVP CHASER.

If two players tie, compare their freeze timestamps and then successful freezes per minute.

## 3.11 Team and Individual Scoring

Proposed initial scoring:

| Action | Points |
|---|---:|
| Successful unique freeze | +100 |
| Successful rescue | +50 |
| Survive the match | +100 |
| BARF team victory bonus | +150 |
| PANI team victory bonus | +150 |

Scoring values must be configurable.

The individual chaser leaderboard and overall team victory must be calculated separately.

---

# 4. Character and Mascot System

## 4.1 Mascot Overview

BARF-PANI must contain exactly two official base character mascots.

Both mascots must be male characters with distinct visual identities.

No additional base character models or gender variants are included in the initial version.

### Mascot 1: BARF

**Role:** Chaser

Character identity:

- Male cartoon character.
- Winter-themed appearance.
- Snowflake branding.
- Distinctive winter clothing.
- Aggressive but friendly expression.
- Energetic chasing animations.

Visual characteristics:

- Winter jacket or hoodie.
- Snowflake emblem.
- Winter-themed headwear.
- Distinctive hairstyle.
- Sporty footwear.

### Mascot 2: PANI

**Role:** Runner

Character identity:

- Male cartoon character.
- Water-themed appearance.
- Water-drop branding.
- Sporty clothing.
- Friendly and energetic expression.
- Running and rescue animations.

Visual characteristics:

- Sporty hoodie or athletic shirt.
- Water-drop emblem.
- Sporty cap.
- Distinctive hairstyle.
- Athletic shoes.

## 4.2 Mascot Assignment

The mascot must be determined by the player's assigned team.

| Assigned team | Mascot |
|---|---|
| BARF | BARF mascot |
| PANI | PANI mascot |

Players cannot manually select their team mascot independently of their assigned team.

## 4.3 Color Customization

Players must be able to choose their preferred colors for both mascot models.

Each user profile should store two independent color preferences:

- BARF mascot color.
- PANI mascot color.

Suggested initial colors:

- Blue.
- Red.
- Green.
- Yellow.
- Purple.
- Pink.
- Orange.
- Cyan.

The game administrator must be able to manage the available color palette.

Color customization must not change:

- Character geometry.
- Character proportions.
- Mascot identity.
- Team assignment.
- Gameplay attributes.
- Movement speed.
- Collision dimensions.

## 4.4 Visual Consistency

Every color variant must retain the original character's:

- Face.
- Hairstyle.
- Body structure.
- Outfit design.
- Animation skeleton.
- Character proportions.

Only designated materials and color regions should change.

## 4.5 Mascot Animation Requirements

BARF mascot animations:

- Idle.
- Running.
- Turning.
- Chasing.
- Celebrating.
- Victory.
- Defeat.

PANI mascot animations:

- Idle.
- Running.
- Turning.
- Frozen.
- Rescued.
- Celebrating.
- Victory.
- Defeat.

Frozen and rescued states must have dedicated visual effects.

---

# 5. Room Management System

## 5.1 Room Types

The game must support two room types.

### Public Rooms

- Visible to the matchmaking system.
- Players can join automatically.
- Matchmaking should prioritize rooms with available slots.
- Room capacity must not exceed 16.

### Private Rooms

- Created by a player.
- Identified through a unique room code.
- Accessible only to players with the room code or authorized invitation.
- The room host controls match initiation and configurable room settings.

## 5.2 Room Configuration

Each room must support:

| Setting | Initial default |
|---|---|
| Visibility | Public |
| Maximum players | 16 |
| Minimum players | 4 |
| Match duration | 180 seconds |
| Chaser ratio | 30% |
| Map | Random or selected |
| Room status | Waiting |

## 5.3 Room States

- CREATED
- WAITING
- STARTING
- PLAYING
- FINISHED
- CLOSED

## 5.4 Room Host Responsibilities

The host can:

- Start a match.
- Select an available map.
- Change permitted room settings.
- Invite other players.
- Close the room.

The host cannot override server-side gameplay rules or manipulate scores.

## 5.5 Room Lifecycle

1. Player creates a room.
2. Server generates a unique room code.
3. Other players join.
4. Lobby information updates in real time.
5. Host starts the match.
6. Team allocation takes place.
7. Match begins.
8. Results are announced.
9. Room returns to the waiting state or closes.

---

# 6. Map and Arena System

## 6.1 Map Requirements

The game must support multiple independent arena maps.

Each map must define:

- Map dimensions.
- Walkable areas.
- Collision boundaries.
- Obstacles.
- Player spawn locations.
- Visual assets.
- Map identifier.
- Map metadata.

## 6.2 Initial Maps

### Map 1: Mohalla Playground

A traditional North Indian neighbourhood-inspired arena.

Elements:
- Houses.
- Trees.
- Walls.
- Open playground.
- Different movement routes.

### Map 2: Fun Park

A colourful recreational playground.

Elements:
- Play structures.
- Decorative obstacles.
- Open movement areas.
- Multiple paths.

### Map 3: Ice Valley

A winter-themed environment.

Elements:
- Snow-covered ground.
- Ice-themed decoration.
- Snow structures.
- Arena obstacles.

## 6.3 Map Balancing

Every map must:

- Support up to 16 players.
- Have balanced spawn positions.
- Prevent players from becoming permanently trapped.
- Provide sufficient movement space.
- Have consistent collision rules.
- Avoid unfair advantages for either team.

The first release should use static arena layouts rather than dynamically generated maps.

---

# 7. Player Controls and Movement

## 7.1 Desktop Controls

| Key | Action |
|---|---|
| W | Move upward |
| A | Move left |
| S | Move downward |
| D | Move right |
| Arrow keys | Alternative movement |
| ESC | Open pause/settings menu |

## 7.2 Mobile Browser Controls

Mobile browsers must support:

- Virtual joystick.
- Touch-friendly navigation.
- Responsive game interface.
- Fullscreen where supported.
- Touch input handling.

The mobile interface must not rely on keyboard input.

## 7.3 Movement Requirements

The game must provide:

- Continuous 2D movement.
- Smooth directional transitions.
- Diagonal movement normalization.
- Wall collision detection.
- Character animation synchronization.
- Server-side movement validation.

## 7.4 Initial Movement Configuration

Proposed starting configuration:

| Property | Value |
|---|---:|
| Normal movement speed | 200 game units/second |
| Simulation tick rate | 30 ticks/second |
| Target rendering | 60 FPS |
| Initial state update rate | 15–20 updates/second |

All values must be configurable for balancing and performance testing.

---

# 8. User Interface and User Experience

## 8.1 Main Screens

The application must include the following screens:

1. Loading screen.
2. Welcome screen.
3. Login and registration.
4. Guest entry.
5. Main menu.
6. Player profile.
7. Character customization.
8. Public matchmaking.
9. Create private room.
10. Join private room.
11. Room lobby.
12. Map selection.
13. Match countdown.
14. Gameplay arena.
15. Pause/settings.
16. Match results.
17. Match history.
18. Leaderboard.

## 8.2 Main Menu

The main menu must provide:

- Play.
- Create Room.
- Join Room.
- Customize Character.
- Profile.
- Statistics.
- Settings.

## 8.3 Lobby Interface

The lobby must display:

- Room code.
- Player list.
- Number of connected players.
- Maximum room capacity.
- Host indicator.
- Selected map.
- Match duration.
- Ready status.
- Start Match button.

## 8.4 Gameplay HUD

The gameplay interface must display:

- Match timer.
- Current team.
- Team member count.
- Frozen player count.
- Active player count.
- Player names.
- Current player status.
- Chaser leaderboard.
- Freeze/rescue notifications.

## 8.5 Results Screen

The results screen must show:

- Winning team.
- Match duration.
- Team performance.
- Individual player results.
- Number of successful freezes.
- Number of rescues.
- Number of survivors.
- MVP Chaser.
- Player statistics.

---

# 9. System Architecture

## 9.1 Architecture Overview

BARF-PANI will use a modular client-server architecture.

The game client communicates with the game server through Socket.IO.

The server validates all gameplay events and distributes authoritative game state.

## 9.2 Logical Architecture

```text
                  BARF-PANI
                      |
              FRONTEND CLIENT
                      |
          React + TypeScript + Phaser
                      |
              Socket.IO Client
                      |
               GAME SERVER
                      |
       Node.js + Express + Socket.IO
                      |
        ---------------------------
        |            |            |
    RoomManager  GameEngine  Matchmaker
        |            |            |
        |       CollisionEngine   |
        |       FreezeManager     |
        |       RescueManager     |
        |       ScoreManager      |
        |            |            |
        ---------------------------
                      |
              DATA MANAGEMENT
                      |
             ----------------
             |              |
          MongoDB          Redis
       Persistent Data   Live State
```

## 9.3 Server Authority

The server must be the single source of truth for:

- Player team.
- Player state.
- Player position.
- Collision validation.
- Freeze operations.
- Rescue operations.
- Match timing.
- Scoring.
- Match results.

The client must not be allowed to directly modify these values.

## 9.4 Client Prediction

To provide responsive movement:

- The local client may predict its own movement.
- The server validates movement inputs.
- Server snapshots synchronize player positions.
- Client interpolation smooths remote player movement.
- Server reconciliation corrects differences.

---

# 10. Backend Functional Modules

## 10.1 Authentication Module

Responsibilities:

- Registration.
- Login.
- Logout.
- Guest access.
- Session management.
- Account validation.
- Profile retrieval.

## 10.2 User Module

Responsibilities:

- Player information.
- Username management.
- Avatar settings.
- Mascot color preferences.
- Statistics.
- Match history.

## 10.3 Room Manager

Responsibilities:

- Room creation.
- Room joining.
- Room leaving.
- Room capacity validation.
- Room code generation.
- Host management.
- Room state management.

## 10.4 Matchmaking Manager

Responsibilities:

- Search available public rooms.
- Assign players to suitable rooms.
- Prevent over-capacity.
- Handle player queueing.
- Start matches when eligible.

## 10.5 Team Allocation Manager

Responsibilities:

- Calculate chaser count.
- Randomly select chasers initially.
- Assign remaining players as runners.
- Ensure valid team allocation.
- Preserve team assignments during the match.

Future versions may support rotating chaser selection.

## 10.6 Game Engine

Responsibilities:

- Initialize matches.
- Maintain game state.
- Process movement.
- Validate collisions.
- Handle freeze events.
- Handle rescue events.
- Update scores.
- Monitor match conditions.
- End matches.

## 10.7 Collision Engine

Responsibilities:

- Detect player contact.
- Check valid team interactions.
- Validate player states.
- Prevent duplicate collision events.
- Apply configured collision distances.

## 10.8 Freeze Manager

Responsibilities:

- Freeze eligible runners.
- Disable movement.
- Record freeze attribution.
- Update freeze counters.
- Broadcast freeze events.

## 10.9 Rescue Manager

Responsibilities:

- Validate rescue requests.
- Detect valid contact.
- Reactivate frozen players.
- Record rescue attribution.
- Update rescue statistics.

## 10.10 Score Manager

Responsibilities:

- Calculate freeze scores.
- Calculate rescue scores.
- Calculate survival scores.
- Calculate team bonuses.
- Generate individual rankings.

## 10.11 Match Manager

Responsibilities:

- Manage match countdown.
- Maintain server-side timer.
- Detect all-runners-frozen condition.
- Evaluate timer expiration.
- Trigger match completion.

## 10.12 Reconnection Manager

Responsibilities:

- Detect lost connections.
- Preserve temporary player state.
- Manage reconnection windows.
- Restore player sessions.
- Handle expired reconnections.

---

# 11. Database Design

MongoDB will store persistent application information.

Active match state should be managed in memory and/or Redis rather than continuously writing every movement update to MongoDB.

## 11.1 Users Collection

```ts
interface User {
  _id: ObjectId;
  username: string;
  email?: string;
  passwordHash?: string;

  profile: {
    avatar?: string;
    createdAt: Date;
  };

  customization: {
    barfColor: string;
    paniColor: string;
  };

  statistics: {
    matchesPlayed: number;
    matchesWon: number;
    totalFreezes: number;
    totalRescues: number;
    totalSurvivals: number;
  };

  createdAt: Date;
  updatedAt: Date;
}
```

## 11.2 Rooms Collection

```ts
interface Room {
  _id: ObjectId;
  roomCode: string;
  hostId: ObjectId;

  visibility: "public" | "private";

  maxPlayers: number;
  minPlayers: number;

  status:
    | "waiting"
    | "starting"
    | "playing"
    | "finished"
    | "closed";

  settings: {
    matchDuration: number;
    chaserPercentage: number;
    mapId: string;
  };

  createdAt: Date;
}
```

## 11.3 Matches Collection

```ts
interface Match {
  _id: ObjectId;
  roomId: ObjectId;
  mapId: string;

  startedAt: Date;
  endedAt?: Date;

  duration: number;

  winningTeam?: "barf" | "pani";

  players: {
    userId: ObjectId;
    team: "barf" | "pani";

    freezes: number;
    rescues: number;

    survived: boolean;
    disconnected: boolean;
  }[];

  mvpChaserId?: ObjectId;
}
```

## 11.4 Match Events Collection

```ts
interface MatchEvent {
  _id: ObjectId;
  matchId: ObjectId;

  eventType:
    | "freeze"
    | "rescue"
    | "disconnect"
    | "reconnect";

  actorId: ObjectId;
  targetId?: ObjectId;

  timestamp: Date;
}
```

## 11.5 Maps Collection

```ts
interface GameMap {
  _id: string;
  name: string;
  description: string;

  dimensions: {
    width: number;
    height: number;
  };

  assetPath: string;
  collisionData: object;

  isActive: boolean;
}
```

## 11.6 Database Indexes

Recommended indexes:

| Collection | Index |
|---|---|
| Users | Unique username |
| Users | Unique email where provided |
| Rooms | Unique roomCode |
| Rooms | status + visibility |
| Matches | roomId + startedAt |
| Matches | player userId |
| MatchEvents | matchId + timestamp |
| Maps | isActive |

---

# 12. Real-Time Communication Specification

## 12.1 Communication Protocol

The application will use WebSocket communication through Socket.IO.

The server must validate every incoming event.

## 12.2 Client-to-Server Events

| Event | Description |
|---|---|
| room:create | Create room |
| room:join | Join room |
| room:leave | Leave room |
| room:ready | Set ready status |
| room:start | Request match start |
| player:input | Send movement input |
| player:heartbeat | Connection health |
| player:reconnect | Reconnect to match |
| player:customize | Update permitted customization |

## 12.3 Server-to-Client Events

| Event | Description |
|---|---|
| room:created | Room successfully created |
| room:joined | Room joined |
| room:update | Lobby updated |
| room:error | Room error |
| game:countdown | Countdown started |
| game:start | Match started |
| game:state | Game state update |
| player:moved | Player movement update |
| player:frozen | Runner frozen |
| player:rescued | Runner rescued |
| game:timer | Match timer update |
| game:leaderboard | Score update |
| game:end | Match completed |
| game:results | Final match results |

## 12.4 Event Validation

Every gameplay event must validate:

- Authenticated player identity.
- Room membership.
- Match status.
- Player team.
- Player state.
- Event parameters.
- Movement constraints.
- Event timing.

The server must reject invalid events without modifying game state.

---

# 13. API Requirements

REST APIs will be used for persistent application operations.

Socket.IO will be used for real-time gameplay.

## 13.1 Authentication APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/register | Register |
| POST | /api/auth/login | Login |
| POST | /api/auth/logout | Logout |
| GET | /api/auth/me | Current user |

## 13.2 User APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/users/me | Retrieve profile |
| PATCH | /api/users/me | Update profile |
| PATCH | /api/users/me/customization | Update mascot colors |
| GET | /api/users/me/statistics | Retrieve statistics |
| GET | /api/users/me/matches | Match history |

## 13.3 Room APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/rooms | Create room |
| GET | /api/rooms | Discover public rooms |
| GET | /api/rooms/:code | Room information |
| POST | /api/rooms/:code/join | Join room |
| POST | /api/rooms/:code/leave | Leave room |

## 13.4 Match APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/matches/:id | Match information |
| GET | /api/matches/:id/results | Match results |
| GET | /api/leaderboard | Player leaderboard |
| GET | /api/maps | Available maps |

All APIs must use request validation and appropriate authorization.

---

# 14. Non-Functional Requirements

## 14.1 Performance

- The game should target 60 FPS on supported desktop hardware.
- The game should maintain playable performance on supported mobile browsers.
- The server simulation should initially target 30 ticks per second.
- Network updates should be optimized to avoid unnecessary traffic.
- The application should use asset compression and lazy loading where appropriate.
- The interface should respond promptly to user input.

## 14.2 Scalability

- A room must support a maximum of 16 players.
- Multiple rooms should operate independently.
- The backend must support horizontal scaling.
- Redis should support distributed room coordination when needed.
- Match state must be isolated between rooms.
- Database operations must not block the game simulation loop.

The 16-player limit applies per room, not to the entire platform.

## 14.3 Reliability

- Unexpected player disconnections must not crash a match.
- A player should be able to reconnect within the configured grace period.
- Invalid events must not corrupt game state.
- Match results must be stored reliably.
- Server failures must be logged and monitored.

## 14.4 Security

- Passwords must be hashed using a modern password-hashing algorithm.
- Authentication tokens must be securely managed.
- Private room codes must be sufficiently unpredictable.
- User inputs must be validated.
- Server-side authorization must protect room operations.
- Rate limiting must protect sensitive APIs.
- The server must prevent client-side score manipulation.
- The server must validate movement and collision events.

## 14.5 Compatibility

The web application must support current versions of:

- Google Chrome.
- Microsoft Edge.
- Mozilla Firefox.
- Safari.

Responsive layouts must support desktop, laptop, tablet, and mobile browser screens.

## 14.6 Maintainability

- The codebase must use TypeScript.
- Game rules must be separated from rendering.
- Backend services must be modular.
- Shared types must be maintained in a common package.
- Game configuration must be externalized.
- Automated testing must be included.

## 14.7 Accessibility and Usability

- Text must remain readable.
- Controls must be clearly identifiable.
- Team identity must not depend on color alone.
- Touch targets must be suitable for mobile devices.
- Audio must have independent volume controls.
- Important game events must have visual feedback.

---

# 15. Error Handling and Exceptional Conditions

| Scenario | Expected behaviour |
|---|---|
| Room is full | Reject join request |
| Invalid room code | Display error |
| Player joins during active match | Reject or place in spectator/waiting state |
| Player disconnects | Begin reconnection grace period |
| Player reconnects | Restore authorized match state |
| Chaser disconnects | Apply disconnection policy |
| Runner disconnects | Apply disconnection policy |
| Server detects invalid movement | Reject or correct movement |
| Duplicate freeze event | Ignore duplicate |
| Duplicate rescue event | Ignore duplicate |
| Match timer expires | Calculate results |
| All runners frozen | End match immediately |
| Database unavailable | Preserve active simulation where possible and retry persistence |
| Invalid map | Use configured fallback map |

---

# 16. Testing Requirements

## 16.1 Unit Testing

Test individual modules:

- Team allocation.
- Freeze manager.
- Rescue manager.
- Collision engine.
- Score manager.
- Match winner calculation.
- Room capacity validation.
- Reconnection manager.

## 16.2 Integration Testing

Verify:

- React and Phaser integration.
- Client-server communication.
- Room creation and joining.
- Match initialization.
- Team assignment.
- Freeze and rescue synchronization.
- Match completion.
- Database persistence.

## 16.3 Multiplayer Testing

Test scenarios with:

- 4 players.
- 8 players.
- 10 players.
- 12 players.
- 16 players.

Verify that players see consistent game states.

## 16.4 Gameplay Testing

Important test cases:

1. Chaser touches a runner.
2. Runner becomes frozen.
3. Frozen runner cannot move.
4. Another runner rescues the frozen player.
5. Rescued player can move.
6. Chaser freezes the rescued player again.
7. All runners become frozen.
8. Timer expires with active runners.
9. Chaser leaderboard is calculated.
10. Match results are saved correctly.

## 16.5 Performance Testing

- Multiple simultaneous rooms.
- Maximum room capacity.
- High-frequency movement input.
- Network latency.
- Temporary packet loss.
- Player reconnection.
- Server resource utilization.

## 16.6 Security Testing

- Unauthorized room access.
- Invalid player movement.
- Fake freeze events.
- Fake rescue events.
- Score manipulation.
- Duplicate socket events.
- Room code guessing.
- Authentication failures.

---

# 17. Deployment and Infrastructure

## 17.1 Deployment Architecture

```text
                 INTERNET
                     |
              WEB APPLICATION
                     |
              CDN / HTTPS
                     |
              REACT FRONTEND
                     |
                GAME CLIENT
                     |
              WEBSOCKET SERVER
                     |
             NODE.JS GAME SERVER
                     |
          -----------------------
          |                     |
       MONGODB                REDIS
          |                     |
     Persistent Data       Active State
```

## 17.2 Deployment Requirements

- HTTPS-enabled hosting.
- WebSocket-compatible server hosting.
- Environment variable management.
- Database backups.
- Server logging.
- Error monitoring.
- Health checks.
- Asset hosting.
- Production build optimization.

## 17.3 Environment Configuration

The project should maintain separate configurations for:

- Development.
- Testing.
- Staging.
- Production.

Sensitive credentials must never be committed to GitHub.

---

# 18. Development Phases

## Phase 1 – Project Foundation

Deliverables:

- Repository initialization.
- Monorepo structure.
- React setup.
- Phaser setup.
- TypeScript configuration.
- Backend initialization.
- Shared types.
- Basic arena rendering.

## Phase 2 – Core Gameplay

Deliverables:

- Player movement.
- Two mascots.
- Mascot color customization.
- Chaser and runner states.
- Freeze mechanics.
- Rescue mechanics.
- Match timer.
- Winner calculation.

## Phase 3 – Multiplayer Infrastructure

Deliverables:

- Socket.IO setup.
- Multiplayer connections.
- Server-authoritative movement.
- Room management.
- Real-time state synchronization.
- Collision validation.
- Match management.

## Phase 4 – Lobby and Matchmaking

Deliverables:

- Public matchmaking.
- Private room creation.
- Room codes.
- Player lists.
- Ready system.
- Team allocation.
- Countdown.

## Phase 5 – Maps and Visual Experience

Deliverables:

- Multiple arenas.
- Map collision systems.
- Character animations.
- Freeze effects.
- Rescue effects.
- Sound effects.
- Gameplay HUD.

## Phase 6 – Accounts and Statistics

Deliverables:

- Registration and login.
- Player profiles.
- Persistent mascot preferences.
- Match history.
- Player statistics.
- Leaderboards.

## Phase 7 – Testing and Launch

Deliverables:

- Multiplayer load testing.
- Security testing.
- Performance optimization.
- Mobile browser testing.
- Production deployment.
- Monitoring.

---

# 19. Acceptance Criteria

The initial release will be considered functionally complete when the following requirements are satisfied.

| ID | Acceptance requirement |
|---|---|
| AC-01 | Players can access the game through a browser. |
| AC-02 | Players can create and join rooms. |
| AC-03 | Public and private rooms work correctly. |
| AC-04 | A room supports up to 16 players. |
| AC-05 | The server automatically assigns teams. |
| AC-06 | A 10-player match assigns 3 chasers and 7 runners. |
| AC-07 | Players can move around the arena. |
| AC-08 | Chasers can freeze runners through contact. |
| AC-09 | Frozen players cannot move. |
| AC-10 | Active runners can rescue frozen teammates. |
| AC-11 | Rescued players can move again. |
| AC-12 | The match ends when all runners are frozen. |
| AC-13 | The match ends when the timer expires. |
| AC-14 | Unfrozen runners win when the timer expires. |
| AC-15 | BARF wins when all runners are frozen. |
| AC-16 | The best-performing chaser is identified. |
| AC-17 | Players can customize both mascot color preferences. |
| AC-18 | The game supports multiple arena maps. |
| AC-19 | Match results are saved. |
| AC-20 | The game supports responsive desktop and mobile browsers. |

---

# 20. Future Enhancements

The following features are planned possibilities, not mandatory initial-release requirements.

### Social Features
- Friends list.
- Player invitations.
- In-game reactions.
- Private tournaments.
- Player reporting.

### Competitive Features
- Ranked matchmaking.
- Seasonal leaderboards.
- Daily challenges.
- Achievement badges.
- Matchmaking ratings.

### Customization
- Additional color palettes.
- Cosmetic accessories for the two existing mascots.
- Emotes.
- Cosmetic effects.
- Custom name tags.

### Game Modes
- Quick Match.
- Private Match.
- Team Challenge.
- Special Event Matches.
- Custom Room Rules.

### Platform Expansion
- Installable Progressive Web App.
- Android application.
- iOS application.
- Shared account and multiplayer backend.

---

# 21. Assumptions and Open Decisions

The following assumptions are used to make this SRS implementable. They should be confirmed or adjusted during development.

| Item | Initial assumption |
|---|---|
| Minimum players | 4 |
| Maximum players | 16 |
| Match duration | 180 seconds |
| Chaser allocation | Approximately 30% |
| Initial chaser selection | Random |
| Freeze scoring | Unique freezes per chaser |
| Rescue scoring | 50 points |
| Movement speed | Same for both teams |
| Collision detection | Server-authoritative |
| Reconnection grace period | 20 seconds |
| Initial maps | 3 |
| Mascot models | Exactly 2 |
| Mascot genders | Both male |
| Mascot assignment | Based on team |
| Mascot colors | Independently customizable |
| Mobile platform | Responsive mobile web only |

Additional decisions to finalize before production:

1. Whether a room host can manually select chasers.
2. Whether chaser selection rotates between matches.
3. Whether a chaser can receive credit for freezing the same runner again after a rescue.
4. Whether spectators can join an ongoing match.
5. Whether custom rooms can modify match duration.

---

# 22. Final Product Definition

BARF-PANI is a browser-based real-time multiplayer arena game with two teams, two unique male mascots, customizable character colors, multiple maps, public and private rooms, and competitive freeze-and-rescue gameplay.

The core game experience must remain simple:

**BARF catches. PANI escapes. BARF freezes. PANI rescues.**

The match is won by the PANI team if at least one eligible runner survives unfrozen until the timer expires. The BARF team wins if every runner becomes frozen before the timer expires.

The system additionally identifies the highest-performing chaser based on successful freezes.

The initial product must prioritize responsive gameplay, accurate multiplayer synchronization, fair team allocation, reliable game-state management, and a consistent visual identity.

**End of Software Requirements Specification**

**Document:** BARF-PANI SRS  
**Version:** 1.0  
**Status:** Ready for technical review and development planning.