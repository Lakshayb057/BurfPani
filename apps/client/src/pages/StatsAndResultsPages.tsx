import { useEffect, useState } from 'react';
import { MAPS, type GlobalLeaderboardEntry, type MatchHistoryItem } from '@barf-pani/shared';
import { Crown, RotateCcw, Trophy, Snowflake, Droplets, Medal, Home } from 'lucide-react';
import { ArcadeBackdrop, PageBackHeader } from '../components/ArcadeDecor';
import { GroundThumbnail } from '../components/MapSelectionModal';
import { MascotPreview } from '../components/MascotPreview';
import { useGame } from '../context/GameContext';
import { apiClient } from '../services/apiClient';

export function MatchResultsScreen() {
  const { results, room, setScreen, leaveRoom } = useGame();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (room?.visibility !== 'public' || !room.autoStartAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [room?.visibility, room?.autoStartAt]);

  if (!results) return null;

  const publicRestartSecLeft =
    room?.visibility === 'public' && room.autoStartAt
      ? Math.max(0, Math.ceil((room.autoStartAt - nowMs) / 1000))
      : null;

  const isBarfWin = results.winningTeam === 'barf';
  const survivorsCount = results.players.filter((p) => p.team === 'pani' && p.survived).length;
  const totalFreezes = results.players.reduce((sum, p) => sum + p.freezes, 0);
  const totalRescues = results.players.reduce((sum, p) => sum + p.rescues, 0);
  const mvpPlayer = results.mvpChaserId
    ? results.players.find((p) => p.userId === results.mvpChaserId)
    : undefined;
  const winningSample = results.players.find((p) => p.team === results.winningTeam);

  return (
    <ArcadeBackdrop>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        {/* Victory Podium Banner */}
        <div
          className={`arcade-card relative overflow-hidden rounded-3xl border p-6 sm:p-8 ${
            isBarfWin
              ? 'border-rose-300/40 bg-gradient-to-br from-rose-500/25 via-slate-900/35 to-slate-950/45'
              : 'border-cyan-300/40 bg-gradient-to-br from-cyan-500/25 via-slate-900/35 to-slate-950/45'
          }`}
        >
          <div className="grid items-center gap-6 md:grid-cols-12">
            <div className="flex justify-center md:col-span-3">
              <MascotPreview
                mascot={results.winningTeam}
                color={winningSample?.color ?? (isBarfWin ? 'red' : 'blue')}
                state="victory"
                size={136}
              />
            </div>

            <div className="text-center md:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1 text-xs font-black uppercase tracking-widest text-white">
                {isBarfWin ? (
                  <Snowflake className="h-4 w-4 text-rose-300" />
                ) : (
                  <Droplets className="h-4 w-4 text-cyan-300" />
                )}
                {results.reason === 'all_runners_frozen'
                  ? 'All Runners Frozen!'
                  : 'Match Timer Expired!'}
              </div>
              <h1 className="mt-3 text-4xl font-black tracking-tight text-white sm:text-5xl">
                {isBarfWin ? 'BARF TEAM WINS!' : 'PANI TEAM WINS!'}
              </h1>
              <p className="mt-2 text-sm text-slate-300">
                Ground: {MAPS[results.mapId]?.name} • Elapsed: {results.elapsedSec}s /{' '}
                {results.durationSec}s
              </p>

              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="glass-subcard rounded-2xl p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-200/80">Freezes</div>
                  <div className="text-2xl font-black text-rose-300">{totalFreezes}</div>
                </div>
                <div className="glass-subcard rounded-2xl p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-200/80">Rescues</div>
                  <div className="text-2xl font-black text-cyan-300">{totalRescues}</div>
                </div>
                <div className="glass-subcard rounded-2xl p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-200/80">Survivors</div>
                  <div className="text-2xl font-black text-emerald-300">{survivorsCount}</div>
                </div>
              </div>
            </div>

            <div className="hidden md:col-span-3 md:block">
              {MAPS[results.mapId] && <GroundThumbnail map={MAPS[results.mapId]} />}
            </div>
          </div>
        </div>

        {/* MVP Chaser Spotlight */}
        {results.mvpChaserName && (
          <div className="arcade-card flex flex-wrap items-center justify-between gap-4 rounded-3xl border-amber-300/45 bg-gradient-to-r from-amber-500/20 via-slate-900/35 to-slate-900/35 p-5">
            <div className="flex items-center gap-4">
              <div className="glass-subcard relative rounded-2xl border-amber-300/35 p-1.5">
                <MascotPreview
                  mascot="barf"
                  color={mvpPlayer?.color ?? 'red'}
                  state="victory"
                  size={74}
                />
                <Crown className="absolute -top-2 -right-2 h-6 w-6 text-amber-400 drop-shadow" />
              </div>
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                  MVP Chaser Award
                </div>
                <div className="text-2xl font-black text-white">{results.mvpChaserName}</div>
                <div className="text-xs text-slate-200/85">
                  Fastest &amp; highest unique freeze leader
                </div>
              </div>
            </div>
            <div className="glass-subcard rounded-2xl border-amber-300/35 px-5 py-3 text-right">
              <div className="text-xs font-bold uppercase text-slate-200/80">Unique Freezes</div>
              <div className="text-3xl font-black text-amber-300">
                {results.chaserLeaderboard[0]?.uniqueFreezes ?? 0} ❄
              </div>
            </div>
          </div>
        )}

        {/* Full Scoreboard */}
        <div className="arcade-card overflow-x-auto rounded-3xl p-5">
          <h2 className="mb-4 text-sm font-black uppercase tracking-wider text-slate-300">
            Player Match Statistics
          </h2>
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2.5">Player</th>
                <th className="py-2.5">Team</th>
                <th className="py-2.5 text-right">Freezes</th>
                <th className="py-2.5 text-right">Rescues</th>
                <th className="py-2.5 text-center">Survived</th>
                <th className="py-2.5 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {results.players.map((p) => (
                <tr key={p.userId} className="hover:bg-white/[0.02]">
                  <td className="py-3">
                    <div className="flex items-center gap-3">
                      <MascotPreview
                        mascot={p.team}
                        color={p.color}
                        state={p.isWinner ? 'victory' : 'defeat'}
                        size={42}
                        animate={false}
                      />
                      <span className="font-extrabold text-white">{p.username}</span>
                      {p.isMvpChaser && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-300">
                          MVP
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-black uppercase ${
                        p.team === 'barf'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {p.team === 'barf' ? '❄' : '💧'} {p.team}
                    </span>
                  </td>
                  <td className="py-3 text-right font-mono text-slate-200">
                    {p.uniqueFreezes}
                    {p.freezes > p.uniqueFreezes && (
                      <span className="text-xs text-slate-500"> ({p.freezes})</span>
                    )}
                  </td>
                  <td className="py-3 text-right font-mono text-slate-200">{p.rescues}</td>
                  <td className="py-3 text-center text-xs font-semibold">
                    {p.team === 'pani' ? (
                      p.survived ? (
                        <span className="text-emerald-300">✅ Survived</span>
                      ) : (
                        <span className="text-sky-300">❄ Frozen</span>
                      )
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="py-3 text-right font-mono text-base font-black text-amber-300">
                    {p.score}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-3">
          {room?.visibility === 'public' && (
            <div className="glass-subcard flex flex-wrap items-center justify-between gap-3 rounded-2xl border-cyan-300/45 bg-cyan-500/15 px-5 py-3.5 text-sm">
              <div className="font-black text-cyan-200">
                Perpetual Public Room •{' '}
                {publicRestartSecLeft !== null
                  ? `Next round auto-starting in ${publicRestartSecLeft}s...`
                  : 'Waiting for 2+ guests in room to auto-start next round'}
              </div>
              {publicRestartSecLeft !== null && (
                <span className="rounded-xl bg-cyan-400 px-3 py-1 font-mono text-sm font-black text-slate-950">
                  {publicRestartSecLeft}s
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            {room && (
              <button
                onClick={() => setScreen('lobby')}
                className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110"
              >
                <RotateCcw className="h-4 w-4" /> Return to Room Lobby
              </button>
            )}
            <button
              onClick={leaveRoom}
              className="glass-btn flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-bold text-white"
            >
              <Home className="h-4 w-4" /> Main Menu
            </button>
          </div>
        </div>
      </div>
    </ArcadeBackdrop>
  );
}

export function MatchHistoryScreen() {
  const { user, setScreen } = useGame();
  const [matches, setMatches] = useState<MatchHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .getMatchHistory()
      .then((res) => setMatches(res.matches))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <ArcadeBackdrop>
      <div className="mx-auto max-w-4xl px-4 py-8">
        <PageBackHeader
          title="Match History"
          subtitle="Your recent arenas, survival streaks, and freeze/rescue stats."
          onBack={() => setScreen('menu')}
        />

        {user?.isGuest && (
          <div className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-200">
            Guest sessions do not persist career match history across accounts. Register an account
            to save your matches permanently!
          </div>
        )}

        {loading ? (
          <div className="arcade-card rounded-3xl p-10 text-center text-sm text-slate-400">
            Loading match history...
          </div>
        ) : matches.length === 0 ? (
          <div className="arcade-card flex flex-col items-center rounded-3xl p-10 text-center">
            <MascotPreview mascot="pani" color={user?.customization.paniColor ?? 'blue'} state="idle" size={90} />
            <p className="mt-3 text-sm font-bold text-white">No completed matches recorded yet.</p>
            <p className="mt-1 text-xs text-slate-400">Jump into an arena match to build your record!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {matches.map((m) => {
              const won = m.winningTeam === m.playerTeam;
              const mapDef = MAPS[m.mapId];
              return (
                <div
                  key={m.matchId}
                  className="arcade-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-24 shrink-0">
                      {mapDef && <GroundThumbnail map={mapDef} />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                            won
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {won ? 'VICTORY' : 'DEFEAT'}
                        </span>
                        <span className="font-extrabold text-white">
                          {mapDef?.name ?? m.mapId}
                        </span>
                        <span className="text-xs font-bold uppercase text-slate-400">
                          ({m.playerTeam})
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {new Date(m.startedAt).toLocaleString()} • {m.playerCount} players
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-bold text-slate-200">
                    <span>Freezes: {m.freezes}</span>
                    <span>Rescues: {m.rescues}</span>
                    <span className="font-mono text-base font-black text-amber-300">
                      {m.score} pts
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ArcadeBackdrop>
  );
}

export function LeaderboardScreen() {
  const { setScreen } = useGame();
  const [entries, setEntries] = useState<GlobalLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .getLeaderboard()
      .then((res) => setEntries(res.leaderboard))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const top3 = entries.slice(0, 3);

  return (
    <ArcadeBackdrop>
      <div className="mx-auto max-w-5xl px-4 py-8">
        <PageBackHeader
          title="Global Leaderboard"
          subtitle="Top registered BARF-PANI competitors worldwide"
          onBack={() => setScreen('menu')}
          rightSlot={
            <div className="flex items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-300">
              <Trophy className="h-4 w-4" /> Ranked by Total Score
            </div>
          }
        />

        {loading ? (
          <div className="arcade-card rounded-3xl p-10 text-center text-sm text-slate-400">
            Loading leaderboard...
          </div>
        ) : entries.length === 0 ? (
          <div className="arcade-card flex flex-col items-center rounded-3xl p-10 text-center">
            <div className="mb-3 flex gap-2">
              <MascotPreview mascot="barf" color="red" state="victory" size={88} />
              <MascotPreview mascot="pani" color="blue" state="victory" size={88} facing="left" />
            </div>
            <p className="text-base font-bold text-white">The Podium Is Open!</p>
            <p className="mt-1 text-xs text-slate-400">
              Complete a match with a registered account to claim the #1 spot.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top 3 Podium Cards */}
            <div className="grid gap-4 sm:grid-cols-3">
              {top3.map((e, idx) => {
                const medalColors = [
                  'border-amber-300/50 from-amber-500/25 to-slate-950/35',
                  'border-slate-200/40 from-slate-300/20 to-slate-950/35',
                  'border-orange-400/45 from-orange-500/20 to-slate-950/35',
                ];
                return (
                  <div
                    key={e.userId}
                    className={`arcade-card flex flex-col items-center rounded-3xl border bg-gradient-to-b p-5 text-center ${
                      medalColors[idx] ?? ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
                      <Medal className="h-4 w-4" /> Rank #{e.rank}
                    </div>
                    <MascotPreview
                      mascot={idx === 0 ? 'barf' : 'pani'}
                      color={idx === 0 ? e.barfColor : e.paniColor}
                      state="victory"
                      size={88}
                    />
                    <div className="mt-1 text-lg font-black text-white">{e.username}</div>
                    <div className="font-mono text-2xl font-black text-amber-300">
                      {e.totalScore} pts
                    </div>
                    <div className="mt-2 text-[11px] text-slate-400">
                      {e.matchesWon} Wins • {e.totalFreezes} Freezes • {e.totalRescues} Rescues
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Full Rankings Table */}
            <div className="arcade-card overflow-x-auto rounded-3xl p-5">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-2.5">Rank</th>
                    <th className="py-2.5">Player</th>
                    <th className="py-2.5 text-right">Matches</th>
                    <th className="py-2.5 text-right">Wins</th>
                    <th className="py-2.5 text-right">Freezes</th>
                    <th className="py-2.5 text-right">Rescues</th>
                    <th className="py-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {entries.map((e) => (
                    <tr key={e.userId} className="hover:bg-white/[0.02]">
                      <td className="py-3 font-mono font-black text-amber-300">#{e.rank}</td>
                      <td className="py-3 font-extrabold text-white">{e.username}</td>
                      <td className="py-3 text-right text-slate-300">{e.matchesPlayed}</td>
                      <td className="py-3 text-right text-emerald-300">{e.matchesWon}</td>
                      <td className="py-3 text-right text-rose-300">{e.totalFreezes}</td>
                      <td className="py-3 text-right text-cyan-300">{e.totalRescues}</td>
                      <td className="py-3 text-right font-mono font-black text-amber-300">
                        {e.totalScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </ArcadeBackdrop>
  );
}
