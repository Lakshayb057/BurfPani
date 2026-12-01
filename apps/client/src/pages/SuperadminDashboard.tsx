import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  Gamepad2,
  KeyRound,
  LogOut,
  Play,
  Search,
  ShieldAlert,
  Snowflake,
  Trash2,
  Trophy,
  UserCheck,
  UserMinus,
  Users,
  Zap,
} from 'lucide-react';
import type { AdminOverviewResponse, Team, UserRole } from '@barf-pani/shared';
import { ArcadeBackdrop } from '../components/ArcadeDecor';
import { useGame } from '../context/GameContext';
import { apiClient } from '../services/apiClient';

type AdminTab = 'rooms' | 'guests' | 'users' | 'matches';

export function SuperadminDashboard() {
  const { user, setScreen, logout } = useGame();
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AdminTab>('rooms');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [issuedReset, setIssuedReset] = useState<{
    username: string;
    token: string;
    expiresAt: string;
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'guests' | 'users' | 'matches';
    ids: string[];
    label: string;
  } | null>(null);

  const isAuthorized = user?.role === 'superadmin' || user?.role === 'admin';

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiClient.getAdminOverview();
      setOverview(data);
      setActionErr(null);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to load command center telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthorized) return;
    void loadOverview();
    const id = window.setInterval(() => {
      void loadOverview();
    }, 2500);
    return () => window.clearInterval(id);
  }, [isAuthorized, loadOverview]);

  const runAction = async (
    key: string,
    successText: string,
    fn: () => Promise<unknown>,
  ) => {
    setBusyKey(key);
    setActionErr(null);
    setActionMsg(null);
    try {
      await fn();
      setActionMsg(successText);
      await loadOverview();
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Command execution failed');
    } finally {
      setBusyKey(null);
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredRooms = useMemo(() => {
    const rooms = overview?.rooms ?? [];
    if (!q) return rooms;
    return rooms.filter(
      (r) =>
        r.roomCode.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.hostUsername.toLowerCase().includes(q) ||
        r.players.some(
          (p) => p.username.toLowerCase().includes(q) || p.userId.toLowerCase().includes(q),
        ),
    );
  }, [overview?.rooms, q]);

  const filteredGuests = useMemo(() => {
    const guests = overview?.guests ?? [];
    if (!q) return guests;
    return guests.filter(
      (g) =>
        g.username.toLowerCase().includes(q) ||
        g.id.toLowerCase().includes(q) ||
        (g.roomCode ?? '').toLowerCase().includes(q),
    );
  }, [overview?.guests, q]);

  const filteredUsers = useMemo(() => {
    const users = overview?.users ?? [];
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q),
    );
  }, [overview?.users, q]);

  const filteredMatches = useMemo(() => {
    const matches = overview?.recentMatches ?? [];
    if (!q) return matches;
    return matches.filter(
      (m) =>
        m.matchId.toLowerCase().includes(q) ||
        m.roomCode.toLowerCase().includes(q) ||
        m.mapId.toLowerCase().includes(q) ||
        m.winningTeam.toLowerCase().includes(q),
    );
  }, [overview?.recentMatches, q]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (ids: string[]) => {
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.has(id));
    setSelectedIds(allSelected ? new Set() : new Set(ids));
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    const { kind, ids, label } = confirmDelete;
    setConfirmDelete(null);
    await runAction(`del-${kind}`, `Deleted ${label} from database`, async () => {
      if (kind === 'guests') {
        await (ids.length === 1
          ? apiClient.adminDeleteGuest(ids[0])
          : apiClient.adminBulkDeleteGuests(ids));
      } else if (kind === 'users') {
        await (ids.length === 1
          ? apiClient.adminDeleteUser(ids[0])
          : apiClient.adminBulkDeleteUsers(ids));
      } else {
        await (ids.length === 1
          ? apiClient.adminDeleteMatch(ids[0])
          : apiClient.adminBulkDeleteMatches(ids));
      }
      setSelectedIds(new Set());
    });
  };

  if (!user || !isAuthorized) {
    return (
      <ArcadeBackdrop>
        <div className="flex min-h-screen items-center justify-center px-4">
          <div className="arcade-card max-w-md rounded-3xl p-8 text-center">
            <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-rose-400" />
            <h1 className="text-xl font-black text-white">Restricted Command Center</h1>
            <p className="mt-2 text-sm text-slate-300">
              Superadmin authorization is required to access master controls.
            </p>
            <button
              onClick={() => setScreen(user ? 'menu' : 'welcome')}
              className="mt-5 rounded-xl bg-cyan-400 px-5 py-2.5 text-sm font-black text-slate-950"
            >
              Return
            </button>
          </div>
        </div>
      </ArcadeBackdrop>
    );
  }

  return (
    <ArcadeBackdrop>
      <div className="flex h-screen flex-col overflow-hidden">
        {/* Top Full-Width Navbar */}
        <header className="arcade-card flex shrink-0 items-center justify-between gap-4 rounded-none border-x-0 border-t-0 border-b border-white/20 px-5 py-3">
          <div className="flex items-center gap-3.5">
            <img
              src="/images/logo-wordmark.png"
              alt="BARF-PANI"
              className="h-9 w-auto object-contain drop-shadow"
            />
            <h1 className="text-base font-black tracking-wide text-white sm:text-lg">
              SUPERADMIN COMMAND CENTER
            </h1>
          </div>

          <button
            onClick={() => void logout()}
            className="glass-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-rose-200 transition hover:border-rose-400/50 hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </header>

        {/* Fixed Left Sidebar + Scrollable Content Area */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Left Sidebar (Flush & Non-Scrollable) */}
          <aside className="arcade-card flex w-full shrink-0 flex-col justify-between gap-3 rounded-none border-y-0 border-l-0 border-r border-white/20 p-3 lg:w-64">
            <div className="flex flex-row gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
              {(
                [
                  {
                    id: 'rooms',
                    label: 'Live Games & Rooms',
                    count: overview?.counts.totalRooms ?? 0,
                    icon: Gamepad2,
                  },
                  {
                    id: 'guests',
                    label: 'Guest Players',
                    count: overview?.guests.length ?? 0,
                    icon: Users,
                  },
                  {
                    id: 'users',
                    label: 'Registered Users',
                    count: overview?.counts.registeredUsers ?? 0,
                    icon: UserCheck,
                  },
                  {
                    id: 'matches',
                    label: 'Match Logs',
                    count: overview?.recentMatches.length ?? 0,
                    icon: Trophy,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTab(item.id);
                      setSelectedIds(new Set());
                    }}
                    className={`flex shrink-0 items-center justify-between gap-2.5 rounded-2xl px-3.5 py-3 text-left text-xs font-black transition ${
                      active
                        ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20'
                        : 'bg-white/5 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-black ${
                        active ? 'bg-slate-950/15 text-slate-950' : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => setScreen('menu')}
              className="glass-btn hidden items-center justify-center gap-2 rounded-2xl px-3.5 py-3 text-xs font-black text-cyan-200 transition hover:border-cyan-400/50 lg:flex"
            >
              <Gamepad2 className="h-4 w-4" />
              Game Menu
            </button>
          </aside>

          {/* Right Workspace */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden p-4 sm:p-5">
            {/* KPI Telemetry Row */}
            <div className="grid shrink-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="arcade-card rounded-2xl p-3.5">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                  <span>Live Matches</span>
                  <Flame className="h-4 w-4 text-rose-400" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-white">
                  {overview?.counts.liveMatches ?? 0}
                </div>
              </div>

              <div className="arcade-card rounded-2xl p-3.5">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                  <span>Active Rooms</span>
                  <Gamepad2 className="h-4 w-4 text-cyan-300" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-white">
                  {overview?.counts.totalRooms ?? 0}
                </div>
              </div>

              <div className="arcade-card rounded-2xl p-3.5">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                  <span>Live Guests</span>
                  <Users className="h-4 w-4 text-amber-300" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-white">
                  {overview?.counts.activeGuests ?? 0}
                </div>
              </div>

              <div className="arcade-card rounded-2xl p-3.5">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                  <span>Registered Accounts</span>
                  <UserCheck className="h-4 w-4 text-emerald-300" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-white">
                  {overview?.counts.registeredUsers ?? 0}
                </div>
              </div>
            </div>

            {/* Status / Reset Token Banners */}
            {actionMsg && (
              <div className="flex shrink-0 items-center justify-between rounded-2xl border border-emerald-400/45 bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-100 backdrop-blur-md">
                <span>{actionMsg}</span>
                <button onClick={() => setActionMsg(null)} className="text-emerald-200 hover:text-white">
                  Dismiss
                </button>
              </div>
            )}
            {actionErr && (
              <div className="flex shrink-0 items-center justify-between rounded-2xl border border-rose-400/45 bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-100 backdrop-blur-md">
                <span>{actionErr}</span>
                <button onClick={() => setActionErr(null)} className="text-rose-200 hover:text-white">
                  Dismiss
                </button>
              </div>
            )}
            {issuedReset && (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/20 px-4 py-2.5 text-xs text-amber-100 backdrop-blur-md">
                <div>
                  <div className="font-black">
                    Single-Use Password Reset Token for {issuedReset.username}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-white">{issuedReset.token}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void navigator.clipboard.writeText(issuedReset.token)}
                    className="flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 font-black text-slate-950"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Token
                  </button>
                  <button
                    onClick={() => setIssuedReset(null)}
                    className="rounded-lg bg-white/10 px-3 py-1.5 font-bold text-white"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}

            {/* Search Bar */}
            <div className="arcade-card flex shrink-0 items-center gap-3 rounded-2xl p-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search room, player, ID, email..."
                  className="glass-input w-full rounded-xl py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Scrollable Data Container Only */}
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {loading && !overview ? (
                <div className="arcade-card rounded-3xl p-12 text-center text-sm font-bold text-slate-300">
                  Initializing Superadmin telemetry...
                </div>
              ) : null}

        {/* TAB 1: LIVE GAMES & ROOMS MASTER CONTROL */}
        {tab === 'rooms' && overview && (
          <div className="space-y-4">
            {filteredRooms.length === 0 ? (
              <div className="arcade-card rounded-3xl p-10 text-center text-sm font-semibold text-slate-300">
                No active or waiting rooms match right now.
              </div>
            ) : (
              filteredRooms.map((room) => (
                <div
                  key={room.roomCode}
                  className="arcade-card rounded-3xl border border-white/20 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-cyan-400/20 px-2.5 py-1 font-mono text-sm font-black tracking-widest text-cyan-200 ring-1 ring-cyan-400/40">
                          {room.roomCode}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase ${
                            room.visibility === 'public'
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-purple-500/20 text-purple-200'
                          }`}
                        >
                          {room.visibility}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase ${
                            room.status === 'playing'
                              ? 'bg-rose-500/25 text-rose-200'
                              : 'bg-amber-500/20 text-amber-200'
                          }`}
                        >
                          {room.status}
                        </span>
                        <span className="text-xs font-bold text-slate-300">
                          Map: {room.mapId} • {room.playerCount}/{room.maxPlayers} players
                        </span>
                      </div>
                      <div className="mt-1.5 text-[11px] font-medium text-slate-400">
                        Room ID: <span className="font-mono text-slate-300">{room.id}</span> • Host:{' '}
                        <span className="text-white">{room.hostUsername}</span>
                      </div>

                      {room.activeMatch && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-bold">
                          <span className="rounded-lg bg-slate-950/60 px-2.5 py-1 text-white">
                            Timer: {room.activeMatch.remainingSec}s
                          </span>
                          <span className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-rose-200">
                            BURF: {room.activeMatch.barfActive}
                          </span>
                          <span className="rounded-lg bg-cyan-500/20 px-2.5 py-1 text-cyan-200">
                            PANI: {room.activeMatch.paniActive} (Frozen: {room.activeMatch.paniFrozen})
                          </span>
                          {room.activeMatch.speedBoostTeam && (
                            <span className="flex items-center gap-1 rounded-lg bg-amber-400/25 px-2.5 py-1 text-amber-200">
                              <Zap className="h-3.5 w-3.5" />
                              {room.activeMatch.speedBoostTeam.toUpperCase()} 1.2x Boost Active
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Master Control Actions */}
                    <div className="flex flex-wrap gap-2">
                      {!room.activeMatch && room.players.filter((p) => p.connected).length >= 2 && (
                        <button
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runAction(
                              `start-${room.roomCode}`,
                              `Force-started match in room ${room.roomCode}`,
                              () => apiClient.adminForceStartRoom(room.roomCode),
                            )
                          }
                          className="flex items-center gap-1 rounded-xl bg-emerald-400 px-3 py-1.5 text-xs font-black text-slate-950 transition hover:brightness-105 disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Force Start
                        </button>
                      )}

                      {room.activeMatch && (
                        <>
                          {(['barf', 'pani'] as Team[]).map((team) => (
                            <button
                              key={`boost-${team}`}
                              disabled={busyKey !== null}
                              onClick={() =>
                                void runAction(
                                  `boost-${room.roomCode}-${team}`,
                                  `Triggered 5s 1.2x speed boost for ${team.toUpperCase()} in ${room.roomCode}`,
                                  () => apiClient.adminTriggerSpeedBoost(room.roomCode, team),
                                )
                              }
                              className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black transition disabled:opacity-50 ${
                                team === 'barf'
                                  ? 'bg-rose-500/25 text-rose-100 ring-1 ring-rose-400/40 hover:bg-rose-500/40'
                                  : 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/40 hover:bg-cyan-500/40'
                              }`}
                            >
                              <Zap className="h-3.5 w-3.5" />
                              Boost {team.toUpperCase()} 1.2x
                            </button>
                          ))}

                          {(['barf', 'pani'] as Team[]).map((winner) => (
                            <button
                              key={`end-${winner}`}
                              disabled={busyKey !== null}
                              onClick={() =>
                                void runAction(
                                  `end-${room.roomCode}-${winner}`,
                                  `Ended match in ${room.roomCode} (${winner.toUpperCase()} Victory)`,
                                  () => apiClient.adminForceEndMatch(room.roomCode, winner),
                                )
                              }
                              className="flex items-center gap-1 rounded-xl bg-amber-400/20 px-3 py-1.5 text-xs font-black text-amber-200 ring-1 ring-amber-400/40 transition hover:bg-amber-400/35 disabled:opacity-50"
                            >
                              <Trophy className="h-3.5 w-3.5" />
                              End: {winner.toUpperCase()} Win
                            </button>
                          ))}
                        </>
                      )}

                      <button
                        disabled={busyKey !== null}
                        onClick={() =>
                          void runAction(
                            `close-${room.roomCode}`,
                            `Closed room ${room.roomCode}`,
                            () => apiClient.adminCloseRoom(room.roomCode),
                          )
                        }
                        className="flex items-center gap-1 rounded-xl bg-rose-600/80 px-3 py-1.5 text-xs font-black text-white transition hover:bg-rose-500 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Close Room
                      </button>
                    </div>
                  </div>

                  {/* Player Roster Table */}
                  <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/35">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Player</th>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2">Team / State</th>
                          <th className="px-3 py-2">Burf / Pani</th>
                          <th className="px-3 py-2">Score</th>
                          <th className="px-3 py-2 text-right">Control</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {room.players.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-3 py-3 text-center text-slate-400">
                              Empty waiting room
                            </td>
                          </tr>
                        ) : (
                          room.players.map((p) => (
                            <tr key={p.userId} className="hover:bg-white/5">
                              <td className="px-3 py-2">
                                <div className="font-bold text-white">
                                  {p.username} {p.isHost ? '(Host)' : ''}
                                </div>
                                <div className="font-mono text-[10px] text-slate-400">
                                  {p.userId}
                                </div>
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${
                                    p.isGuest
                                      ? 'bg-amber-500/20 text-amber-200'
                                      : 'bg-cyan-500/20 text-cyan-200'
                                  }`}
                                >
                                  {p.isGuest ? 'Guest' : 'Registered'}
                                </span>
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-200">
                                {p.team ? `${p.team.toUpperCase()} • ${p.state}` : p.isReady ? 'Ready' : 'Waiting'}
                                {!p.connected && ' (Offline)'}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-200">
                                {p.freezes ?? 0} / {p.rescues ?? 0}
                              </td>
                              <td className="px-3 py-2 font-mono font-bold text-amber-300">
                                {p.score ?? 0}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  disabled={busyKey !== null}
                                  onClick={() =>
                                    void runAction(
                                      `kick-${p.userId}`,
                                      `Removed ${p.username} from ${room.roomCode}`,
                                      () => apiClient.adminKickPlayer(p.userId),
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/35"
                                >
                                  <UserMinus className="h-3 w-3" />
                                  Kick
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: GUEST PLAYERS MONITOR */}
        {tab === 'guests' && overview && (
          <div className="space-y-3">
            {selectedIds.size > 0 && (
              <div className="arcade-card flex items-center justify-between rounded-2xl border border-rose-400/40 px-4 py-2.5 text-xs">
                <span className="font-bold text-white">{selectedIds.size} guest(s) selected</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedIds(new Set())}
                    className="rounded-lg bg-white/10 px-3 py-1.5 font-bold text-slate-200 hover:bg-white/20"
                  >
                    Clear
                  </button>
                  <button
                    disabled={busyKey !== null}
                    onClick={() =>
                      setConfirmDelete({
                        kind: 'guests',
                        ids: Array.from(selectedIds),
                        label: `${selectedIds.size} guest record(s)`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-black text-white hover:bg-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Selected
                  </button>
                </div>
              </div>
            )}

            <div className="arcade-card overflow-hidden rounded-3xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/15 bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-300">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={
                            filteredGuests.length > 0 &&
                            filteredGuests.every((g) => selectedIds.has(g.id))
                          }
                          onChange={() => toggleSelectAll(filteredGuests.map((g) => g.id))}
                          className="h-4 w-4 accent-amber-400"
                          aria-label="Select all guests"
                        />
                      </th>
                      <th className="px-4 py-3">Guest Name</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Room Code</th>
                      <th className="px-4 py-3">Stats</th>
                      <th className="px-4 py-3">Created</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredGuests.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-300">
                          No guest players found.
                        </td>
                      </tr>
                    ) : (
                      filteredGuests.map((g) => (
                        <tr key={g.id} className="hover:bg-white/5">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.has(g.id)}
                              onChange={() => toggleSelect(g.id)}
                              className="h-4 w-4 accent-amber-400"
                              aria-label={`Select ${g.username}`}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-white">{g.username}</div>
                            <div className="font-mono text-[10px] text-slate-400">{g.id}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                                g.isOnline
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-slate-500/25 text-slate-300'
                              }`}
                            >
                              {g.isOnline ? 'Online' : 'Saved'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {g.roomCode ? (
                              <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 font-mono font-bold text-cyan-200">
                                {g.roomCode}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-200">
                            <div className="font-bold text-amber-300">
                              {g.statistics?.totalScore ?? 0} pts • {g.statistics?.matchesWon ?? 0}/
                              {g.statistics?.matchesPlayed ?? 0} wins
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Burf: {g.statistics?.totalFreezes ?? 0} • Pani:{' '}
                              {g.statistics?.totalRescues ?? 0}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-300">
                            {new Date(g.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex justify-end gap-2">
                              {(g.isOnline || g.roomCode) && (
                                <button
                                  disabled={busyKey !== null}
                                  onClick={() =>
                                    void runAction(
                                      `kick-guest-${g.id}`,
                                      `Disconnected guest ${g.username}`,
                                      () => apiClient.adminKickPlayer(g.id),
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/35"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  Kick
                                </button>
                              )}
                              <button
                                disabled={busyKey !== null}
                                onClick={() =>
                                  setConfirmDelete({
                                    kind: 'guests',
                                    ids: [g.id],
                                    label: `guest "${g.username}"`,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/25 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: REGISTERED PLAYERS DATABASE */}
        {tab === 'users' && overview && (
          <div className="space-y-3">
            {selectedIds.size > 0 && (
              <div className="arcade-card flex items-center justify-between rounded-2xl border border-rose-400/40 px-4 py-2.5 text-xs">
                <span className="font-bold text-white">{selectedIds.size} account(s) selected</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedIds(new Set())}
                    className="rounded-lg bg-white/10 px-3 py-1.5 font-bold text-slate-200 hover:bg-white/20"
                  >
                    Clear
                  </button>
                  <button
                    disabled={busyKey !== null}
                    onClick={() =>
                      setConfirmDelete({
                        kind: 'users',
                        ids: Array.from(selectedIds),
                        label: `${selectedIds.size} registered account(s)`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-black text-white hover:bg-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Selected
                  </button>
                </div>
              </div>
            )}

            <div className="arcade-card overflow-hidden rounded-3xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/15 bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-300">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={
                            filteredUsers.some((u) => u.role !== 'superadmin' && u.id !== user.id) &&
                            filteredUsers
                              .filter((u) => u.role !== 'superadmin' && u.id !== user.id)
                              .every((u) => selectedIds.has(u.id))
                          }
                          onChange={() =>
                            toggleSelectAll(
                              filteredUsers
                                .filter((u) => u.role !== 'superadmin' && u.id !== user.id)
                                .map((u) => u.id),
                            )
                          }
                          className="h-4 w-4 accent-amber-400"
                          aria-label="Select all deletable users"
                        />
                      </th>
                      <th className="px-4 py-3">Player</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Career Stats</th>
                      <th className="px-4 py-3">Joined</th>
                      <th className="px-4 py-3 text-right">Master Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-slate-300">
                          No registered players match your search.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const isRoot = u.role === 'superadmin';
                        const isSelf = u.id === user.id;
                        return (
                          <tr key={u.id} className="hover:bg-white/5">
                            <td className="px-4 py-3">
                              {!isRoot && !isSelf ? (
                                <input
                                  type="checkbox"
                                  checked={selectedIds.has(u.id)}
                                  onChange={() => toggleSelect(u.id)}
                                  className="h-4 w-4 accent-amber-400"
                                  aria-label={`Select ${u.username}`}
                                />
                              ) : null}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5 font-bold text-white">
                                {isRoot && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                                {u.username}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">{u.id}</div>
                            </td>
                            <td className="px-4 py-3 text-slate-300">{u.email || '—'}</td>
                            <td className="px-4 py-3">
                              {isRoot ? (
                                <span className="rounded-md bg-amber-400/25 px-2 py-0.5 text-[11px] font-black uppercase text-amber-200">
                                  superadmin
                                </span>
                              ) : (
                                <select
                                  value={u.role}
                                  disabled={busyKey !== null}
                                  onChange={(e) => {
                                    const nextRole = e.target.value as Exclude<UserRole, 'superadmin'>;
                                    void runAction(
                                      `role-${u.id}`,
                                      `Updated ${u.username} role to ${nextRole}`,
                                      () => apiClient.adminUpdateUserAccess(u.id, { role: nextRole }),
                                    );
                                  }}
                                  className="rounded-lg border border-white/20 bg-slate-950/70 px-2 py-1 text-xs font-bold text-white"
                                >
                                  <option value="player">player</option>
                                  <option value="moderator">moderator</option>
                                  <option value="admin">admin</option>
                                </select>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                                  u.isActive
                                    ? 'bg-emerald-500/20 text-emerald-200'
                                    : 'bg-rose-500/25 text-rose-200'
                                }`}
                              >
                                {u.isActive ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" /> Active
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-3 w-3" /> Disabled
                                  </>
                                )}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-200">
                              <div className="font-bold text-amber-300">
                                {u.statistics.totalScore} pts • {u.statistics.matchesWon}/{u.statistics.matchesPlayed} wins
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Burf: {u.statistics.totalFreezes} • Pani: {u.statistics.totalRescues}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-slate-300">
                              {new Date(u.createdAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex justify-end gap-2">
                                {!isRoot && (
                                  <button
                                    disabled={busyKey !== null}
                                    onClick={() =>
                                      void runAction(
                                        `ban-${u.id}`,
                                        `${u.isActive ? 'Deactivated' : 'Reactivated'} ${u.username}`,
                                        () =>
                                          apiClient.adminUpdateUserAccess(u.id, {
                                            isActive: !u.isActive,
                                          }),
                                      )
                                    }
                                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                      u.isActive
                                        ? 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/35'
                                        : 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/35'
                                    }`}
                                  >
                                    {u.isActive ? 'Disable' : 'Enable'}
                                  </button>
                                )}
                                <button
                                  disabled={busyKey !== null}
                                  onClick={async () => {
                                    setBusyKey(`reset-${u.id}`);
                                    setActionErr(null);
                                    try {
                                      const issued = await apiClient.adminIssueResetToken(u.id);
                                      setIssuedReset({
                                        username: u.username,
                                        token: issued.resetToken,
                                        expiresAt: issued.expiresAt,
                                      });
                                    } catch (err) {
                                      setActionErr(
                                        err instanceof Error
                                          ? err.message
                                          : 'Failed to generate reset token',
                                      );
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-400/20 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-400/35"
                                >
                                  <KeyRound className="h-3 w-3" />
                                  Reset Token
                                </button>
                                {!isRoot && !isSelf && (
                                  <button
                                    disabled={busyKey !== null}
                                    onClick={() =>
                                      setConfirmDelete({
                                        kind: 'users',
                                        ids: [u.id],
                                        label: `account "${u.username}"`,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500/25 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Delete
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: RECENT MATCH LOGS */}
        {tab === 'matches' && overview && (
          <div className="space-y-3">
            {selectedIds.size > 0 && (
              <div className="arcade-card flex items-center justify-between rounded-2xl border border-rose-400/40 px-4 py-2.5 text-xs">
                <span className="font-bold text-white">{selectedIds.size} match log(s) selected</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedIds(new Set())}
                    className="rounded-lg bg-white/10 px-3 py-1.5 font-bold text-slate-200 hover:bg-white/20"
                  >
                    Clear
                  </button>
                  <button
                    disabled={busyKey !== null}
                    onClick={() =>
                      setConfirmDelete({
                        kind: 'matches',
                        ids: Array.from(selectedIds),
                        label: `${selectedIds.size} match log(s)`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-black text-white hover:bg-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Selected
                  </button>
                </div>
              </div>
            )}

            <div className="arcade-card overflow-hidden rounded-3xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/15 bg-slate-950/40 text-[11px] uppercase tracking-wider text-slate-300">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={
                            filteredMatches.length > 0 &&
                            filteredMatches.every((m) => selectedIds.has(m.matchId))
                          }
                          onChange={() =>
                            toggleSelectAll(filteredMatches.map((m) => m.matchId))
                          }
                          className="h-4 w-4 accent-amber-400"
                          aria-label="Select all match logs"
                        />
                      </th>
                      <th className="px-4 py-3">Match ID</th>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Map</th>
                      <th className="px-4 py-3">Winner</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3">Players</th>
                      <th className="px-4 py-3">Ended</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredMatches.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-slate-300">
                          No completed matches recorded yet.
                        </td>
                      </tr>
                    ) : (
                      filteredMatches.map((m) => (
                        <tr key={m.matchId} className="hover:bg-white/5">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.has(m.matchId)}
                              onChange={() => toggleSelect(m.matchId)}
                              className="h-4 w-4 accent-amber-400"
                              aria-label={`Select match ${m.matchId}`}
                            />
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-300">
                            {m.matchId}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-cyan-200">
                            {m.roomCode}
                          </td>
                          <td className="px-4 py-3 text-slate-200">{m.mapId}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                m.winningTeam === 'barf'
                                  ? 'bg-rose-500/25 text-rose-200'
                                  : 'bg-cyan-500/25 text-cyan-200'
                              }`}
                            >
                              <Snowflake className="h-3 w-3" />
                              {m.winningTeam}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-300">{m.reason}</td>
                          <td className="px-4 py-3 font-bold text-white">{m.playerCount}</td>
                          <td className="px-4 py-3 text-slate-300">
                            {new Date(m.endedAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              disabled={busyKey !== null}
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'matches',
                                  ids: [m.matchId],
                                  label: `match "${m.matchId.slice(0, 8)}..."`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/25 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
            </div>
          </div>
        </div>
      </div>

      {/* Permanent Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md">
          <div className="glass-modal animate-popup-in w-full max-w-md rounded-3xl p-6">
            <h2 className="text-lg font-black text-white">Confirm Permanent Delete</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-200">
              Are you sure you want to permanently delete{' '}
              <span className="font-black text-rose-300">{confirmDelete.label}</span> from the
              database? This action cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                onClick={() => setConfirmDelete(null)}
                className="glass-btn rounded-xl px-4 py-2 text-xs font-bold text-white"
              >
                Cancel
              </button>
              <button
                onClick={() => void executeConfirmedDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </ArcadeBackdrop>
  );
}
