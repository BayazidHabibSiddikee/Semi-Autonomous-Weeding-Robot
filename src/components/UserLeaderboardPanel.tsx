import React, { useState, useEffect, useCallback } from 'react';
import {
  Award,
  Trophy,
  Star,
  CheckCircle2,
  Lock,
  Zap,
  Target,
  ShieldCheck,
  TrendingUp,
  Flame,
  User,
  Crown,
  Sparkles,
} from 'lucide-react';

export interface EngineeringChallenge {
  id: string;
  title: string;
  category: 'CAD / ROS' | 'Vision & HF' | 'Power & Fleet' | 'Navigation' | 'Laser Weeding';
  description: string;
  xpReward: number;
  badgeName: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  completed: boolean;
}

export interface LeaderboardUser {
  rank: number;
  name: string;
  level: number;
  xp: number;
  completedChallenges: number;
  badge: string;
  isCurrentUser?: boolean;
}

const INITIAL_CHALLENGES: EngineeringChallenge[] = [
  {
    id: 'ch_cad',
    title: 'Modular CAD Chassis & ROS Rig Assembly',
    category: 'CAD / ROS',
    description: 'Design a 4WD arch chassis with differential kinematics, URDF export, and structural BOM verification.',
    xpReward: 250,
    badgeName: 'CAD Master',
    difficulty: 'Medium',
    completed: true,
  },
  {
    id: 'ch_vision',
    title: 'Hugging Face Vision Model mAP Benchmark',
    category: 'Vision & HF',
    description: 'Evaluate Microsoft Florence-2 and DETR models against complex weed cluster images with >90% mAP.',
    xpReward: 300,
    badgeName: 'Vision Expert',
    difficulty: 'Hard',
    completed: true,
  },
  {
    id: 'ch_power',
    title: 'Fleet Charging Station & Battery Physics',
    category: 'Power & Fleet',
    description: 'Configure autonomous charging station dock recall at <20% battery with custom discharge degradation profiles.',
    xpReward: 200,
    badgeName: 'Power Grid Architect',
    difficulty: 'Medium',
    completed: false,
  },
  {
    id: 'ch_nav',
    title: 'ROS-2 U-Turn Navigation & Obstacle Avoidance',
    category: 'Navigation',
    description: 'Navigate row-end turn trajectories with simulated lidar radar and dynamic collision avoidance.',
    xpReward: 350,
    badgeName: 'Navigation Ace',
    difficulty: 'Hard',
    completed: false,
  },
  {
    id: 'ch_laser',
    title: 'Selective Laser Meristem Joule Calibration',
    category: 'Laser Weeding',
    description: 'Calculate optimal Joule-per-stem dosage and execute simulated optical laser strike sweeps.',
    xpReward: 400,
    badgeName: 'Laser Sniper',
    difficulty: 'Expert',
    completed: false,
  },
];

const INITIAL_LEADERBOARD: LeaderboardUser[] = [
  { rank: 1, name: 'Unit_01_Alpha_Weeder', level: 8, xp: 3850, completedChallenges: 5, badge: 'Grand Master' },
  { rank: 2, name: 'Dr. Agro-Bot', level: 7, xp: 3420, completedChallenges: 5, badge: 'Autonomous Architect' },
  { rank: 3, name: 'ROS_Explorer_X', level: 6, xp: 2950, completedChallenges: 4, badge: 'Robotics Specialist' },
  { rank: 4, name: 'Bayazid (Operator)', level: 5, xp: 2450, completedChallenges: 3, badge: 'Vision Expert', isCurrentUser: true },
  { rank: 5, name: 'Field_Cadet_Delta', level: 4, xp: 1800, completedChallenges: 3, badge: 'Cadet First Class' },
  { rank: 6, name: 'GreenHouse_Guardian', level: 3, xp: 1250, completedChallenges: 2, badge: 'Sensor Operator' },
];

const STORAGE_KEY_CHALLENGES = 'weed_laser_challenges_v1';
const STORAGE_KEY_XP = 'weed_laser_user_xp_v1';

interface Props {
  onLogEvent: (msg: string) => void;
}

export const UserLeaderboardPanel: React.FC<Props> = ({ onLogEvent }) => {
  const [challenges, setChallenges] = useState<EngineeringChallenge[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CHALLENGES);
      if (saved) return JSON.parse(saved);
    } catch {}
    return INITIAL_CHALLENGES;
  });

  const [userXp, setUserXp] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_XP);
      if (saved) return Number(saved);
    } catch {}
    return 2450;
  });

  const completedCount = challenges.filter((c) => c.completed).length;
  const userLevel = Math.floor(userXp / 500) + 1;
  const xpIntoLevel = userXp % 500;
  const levelProgressPct = Math.round((xpIntoLevel / 500) * 100);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHALLENGES, JSON.stringify(challenges));
      localStorage.setItem(STORAGE_KEY_XP, String(userXp));
    } catch {}
  }, [challenges, userXp]);

  const handleToggleChallenge = useCallback((id: string) => {
    setChallenges((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const nextCompleted = !c.completed;
          const xpDelta = nextCompleted ? c.xpReward : -c.xpReward;
          setUserXp((xp) => Math.max(0, xp + xpDelta));
          onLogEvent(
            nextCompleted
              ? `[Leaderboard] Completed challenge "${c.title}"! +${c.xpReward} XP awarded.`
              : `[Leaderboard] Marked challenge "${c.title}" as incomplete (-${c.xpReward} XP).`
          );
          return { ...c, completed: nextCompleted };
        }
        return c;
      })
    );
  }, [onLogEvent]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#174D36] via-[#103827] to-slate-900 rounded-xl p-6 text-white shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 font-mono text-xs font-semibold text-emerald-300">
              Robotics Engineering Academy
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 font-mono text-xs font-semibold text-amber-300">
              Level {userLevel} Operator
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">
            User Progress &amp; Engineering Leaderboard
          </h2>
          <p className="text-xs text-emerald-100/80 max-w-2xl">
            Complete agricultural robotics engineering challenges, master CAD design and Hugging Face AI vision benchmarks, and climb the autonomous fleet leaderboard.
          </p>
        </div>

        {/* User Level Card */}
        <div className="bg-white/10 border border-white/20 rounded-xl p-4 min-w-[220px] backdrop-blur-sm space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-emerald-200">Total Experience</span>
            <span className="font-bold text-amber-300 tabular-nums">{userXp} XP</span>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono text-emerald-100">
              <span>Level {userLevel} Progress</span>
              <span>{levelProgressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black/30">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-400 transition-all duration-500"
                style={{ width: `${levelProgressPct}%` }}
              />
            </div>
          </div>
          <div className="text-[11px] font-mono text-emerald-200/90 text-right">
            {completedCount} / {challenges.length} Challenges Cleared
          </div>
        </div>
      </div>

      {/* Main Grid: Challenges left, Leaderboard right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Engineering Challenge Tracker */}
        <div className="lg:col-span-7 bg-white border border-emerald-900/10 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-emerald-900/10 pb-3">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Engineering Challenges &amp; Milestones
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Click any challenge to toggle completion
            </span>
          </div>

          <div className="space-y-3">
            {challenges.map((ch) => (
              <div
                key={ch.id}
                onClick={() => handleToggleChallenge(ch.id)}
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  ch.completed
                    ? 'bg-emerald-50/70 border-emerald-400/70 shadow-sm'
                    : 'bg-[#F8FBF9] border-slate-200 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">{ch.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                          ch.difficulty === 'Expert'
                            ? 'bg-rose-100 text-rose-800'
                            : ch.difficulty === 'Hard'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {ch.difficulty}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-600">
                        {ch.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{ch.description}</p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center border transition-colors ${
                        ch.completed
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-300 text-transparent'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-mono font-semibold text-amber-700 tabular-nums">
                      +{ch.xpReward} XP
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-emerald-900/10 flex items-center justify-between text-[11px] font-mono text-slate-500">
                  <span>Badge Unlock: <strong className="text-slate-800">{ch.badgeName}</strong></span>
                  <span className={ch.completed ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                    {ch.completed ? '✓ Completed' : 'Pending'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Global Fleet Leaderboard */}
        <div className="lg:col-span-5 bg-white border border-emerald-900/10 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-emerald-900/10 pb-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <h3 className="text-sm font-bold text-slate-900">
                Global Autonomous Fleet Leaderboard
              </h3>
            </div>
            <span className="text-xs font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Live Ranking
            </span>
          </div>

          <div className="space-y-2.5">
            {INITIAL_LEADERBOARD.map((item) => {
              const isMe = item.isCurrentUser;
              return (
                <div
                  key={item.rank}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                    isMe
                      ? 'bg-amber-50 border-amber-400 shadow-sm'
                      : 'bg-[#F8FBF9] border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold ${
                        item.rank === 1
                          ? 'bg-amber-400 text-slate-900 shadow'
                          : item.rank === 2
                          ? 'bg-slate-300 text-slate-900'
                          : item.rank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {item.rank === 1 ? <Crown className="w-4 h-4" /> : `#${item.rank}`}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900">{item.name}</span>
                        {isMe && (
                          <span className="px-1.5 py-0.2 bg-amber-200 text-amber-900 rounded text-[9px] font-mono font-semibold">
                            YOU
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {item.badge} · Lvl {item.level}
                      </div>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums">
                    <div className="text-xs font-bold text-slate-900">{item.xp} XP</div>
                    <div className="text-[10px] text-emerald-700">{item.completedChallenges}/5 tasks</div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-xl p-3.5 text-xs text-slate-600 space-y-1.5">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Level Promotion Bonus
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Completing all 5 engineering challenges awards the <strong className="text-slate-800">Autonomous Fleet Architect</strong> badge and unlocks advanced Hugging Face multi-model weights.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
