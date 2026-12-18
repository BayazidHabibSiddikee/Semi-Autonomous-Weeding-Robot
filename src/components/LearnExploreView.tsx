import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  Gauge,
  Leaf,
  Mountain,
  ShieldCheck,
  Sprout,
  Target,
  Trophy,
} from 'lucide-react';
import { UserLeaderboardPanel } from './UserLeaderboardPanel';

type Lesson = {
  id: string;
  track: 'Foundations' | 'Simulation' | 'Autonomy';
  title: string;
  duration: string;
  level: string;
  summary: string;
  objective: string;
  concepts: string[];
  experiment: string;
};

const LESSONS: Lesson[] = [
  {
    id: 'rover-anatomy',
    track: 'Foundations',
    title: 'Meet the agricultural rover',
    duration: '6 min',
    level: 'Beginner',
    summary: 'Understand the chassis, drivetrain, power system, sensors, and treatment tool.',
    objective: 'Identify the main subsystems and explain what each contributes to a field mission.',
    concepts: ['Chassis and wheelbase', 'Differential drive', 'Embedded controller', 'Power and tool modules'],
    experiment: 'Open the rover workshop, select a component, and inspect its purpose before deploying.',
  },
  {
    id: 'field-sensing',
    track: 'Foundations',
    title: 'Read the field with sensors',
    duration: '8 min',
    level: 'Beginner',
    summary: 'Explore how cameras and simulated distance sensors describe the environment.',
    objective: 'Distinguish visual classification from range measurement and understand sensor limitations.',
    concepts: ['RGB vision', 'Multispectral indices', 'Time-of-flight ranging', 'False positives'],
    experiment: 'Open Vision Lab and compare the camera detections with the simulated ToF reading.',
  },
  {
    id: 'collision-basics',
    track: 'Simulation',
    title: 'Why stones stop the rover',
    duration: '10 min',
    level: 'Intermediate',
    summary: 'Learn obstacle clearance, collision envelopes, proximity warnings, and safe recovery.',
    objective: 'Explain why a movement path can intersect an obstacle even when its endpoint appears clear.',
    concepts: ['Collision footprint', 'Swept movement segment', 'Clearance radius', 'Recovery direction'],
    experiment: 'In Simulation Lab, place a rock ahead of the rover and compare a direct approach with a reverse recovery.',
  },
  {
    id: 'path-planning',
    track: 'Simulation',
    title: 'Plan a route through crop rows',
    duration: '12 min',
    level: 'Intermediate',
    summary: 'Understand row coverage, waypoints, obstacle inflation, and replanning.',
    objective: 'Describe how a planner trades off route length, obstacle clearance, and crop safety.',
    concepts: ['Serpentine coverage', 'Waypoints', 'Occupancy and cost maps', 'Dynamic rerouting'],
    experiment: 'Change the obstacle policy and observe the rover response when a field hazard blocks its route.',
  },
  {
    id: 'autonomy-stack',
    track: 'Autonomy',
    title: 'From manual drive to autonomy',
    duration: '14 min',
    level: 'Advanced',
    summary: 'Follow the perception, planning, control, and safety loop behind an autonomous mission.',
    objective: 'Trace a sensor observation through decision-making and into a rover movement command.',
    concepts: ['Perception', 'Localization', 'Planning', 'Control and safety supervisor'],
    experiment: 'Run an autonomous mission and inspect the event console when the rover detects an obstacle.',
  },
  {
    id: 'embedded-control',
    track: 'Autonomy',
    title: 'Connect software to embedded hardware',
    duration: '15 min',
    level: 'Advanced',
    summary: 'Explore how high-level navigation can communicate with motor drivers and microcontrollers.',
    objective: 'Separate high-level mission logic from real-time motor control and hardware safety.',
    concepts: ['ROS 2 nodes', 'Motor drivers', 'Encoder feedback', 'Watchdogs and E-stop'],
    experiment: 'Sketch the data flow from a navigation command to a motor driver, then identify where a watchdog belongs.',
  },
];

const TRACKS = [
  { id: 'All', label: 'All lessons', description: 'A guided path from rover basics to autonomous field work.', icon: BookOpen },
  { id: 'Foundations', label: 'Foundations', description: 'Learn the rover, sensors, and agricultural robotics vocabulary.', icon: Sprout },
  { id: 'Simulation', label: 'Simulation', description: 'Experiment with collisions, field conditions, and navigation.', icon: Mountain },
  { id: 'Autonomy', label: 'Autonomy', description: 'Understand perception, planning, embedded control, and safety.', icon: Bot },
] as const;

export const LearnExploreView: React.FC = () => {
  const [track, setTrack] = useState<(typeof TRACKS)[number]['id']>('All');
  const [selectedId, setSelectedId] = useState('rover-anatomy');
  const [completed, setCompleted] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'lessons' | 'leaderboard'>('lessons');

  const visibleLessons = useMemo(
    () => track === 'All' ? LESSONS : LESSONS.filter((lesson) => lesson.track === track),
    [track]
  );
  const selected = visibleLessons.find((lesson) => lesson.id === selectedId) ?? visibleLessons[0];
  const progress = Math.round((completed.length / LESSONS.length) * 100);

  const chooseTrack = (next: (typeof TRACKS)[number]['id']) => {
    setTrack(next);
    const first = next === 'All' ? LESSONS[0] : LESSONS.find((lesson) => lesson.track === next);
    if (first) setSelectedId(first.id);
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#F5F2E8] px-4 py-6 text-[#17211D] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="relative overflow-hidden rounded-2xl bg-[#174D36] p-6 text-white shadow-sm sm:p-8">
          <div className="pointer-events-none absolute -right-12 -top-20 h-72 w-72 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-2 -top-10 h-52 w-52 rounded-full border border-white/10" />
          <div className="relative grid gap-6 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-100">
                <Leaf className="h-3.5 w-3.5" /> Learn & Explore
              </div>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Understand the machine behind the mission.</h1>
              <p className="max-w-xl text-sm leading-6 text-emerald-50/85 sm:text-base">
                Short, practical lessons connect agricultural robotics concepts to experiments you can run in the rover simulation.
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-[#0F3828]/65 p-4">
              <div className="flex items-center justify-between text-xs text-emerald-100">
                <span>Learning progress</span><span className="font-mono">{completed.length}/{LESSONS.length}</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-[#A8D98C] transition-all" style={{ width: progress + '%' }} />
              </div>
              <div className="mt-2 text-right text-xs text-emerald-100">{progress}% completed</div>
            </div>
          </div>
        </section>

        {/* View Mode Toggle Bar */}
        <div className="flex items-center gap-2 border-b border-[#174D36]/10 pb-3">
          <button
            type="button"
            onClick={() => setViewMode('lessons')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-all ${
              viewMode === 'lessons'
                ? 'bg-[#174D36] text-white border-[#174D36] shadow-sm'
                : 'bg-white text-[#17211D] border-[#174D36]/15 hover:border-[#174D36]/30'
            }`}
          >
            Lessons &amp; Theory Guide
          </button>
          <button
            type="button"
            onClick={() => setViewMode('leaderboard')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 ${
              viewMode === 'leaderboard'
                ? 'bg-[#174D36] text-white border-[#174D36] shadow-sm'
                : 'bg-white text-[#17211D] border-[#174D36]/15 hover:border-[#174D36]/30'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            Engineering Challenges &amp; Leaderboard
          </button>
        </div>

        {viewMode === 'leaderboard' ? (
          <UserLeaderboardPanel onLogEvent={(msg) => console.log(msg)} />
        ) : (
          <>
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {TRACKS.map(({ id, label, description, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => chooseTrack(id)}
              aria-pressed={track === id}
              className={`rounded-xl border p-4 text-left transition-all ${track === id ? 'border-[#5DAA57] bg-white shadow-sm ring-1 ring-[#5DAA57]/20' : 'border-[#174D36]/10 bg-white/65 hover:bg-white'}`}
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8F0E4] text-[#174D36]"><Icon className="h-4 w-4" /></span>
                {track === id && <CheckCircle2 className="h-4 w-4 text-[#39834B]" />}
              </div>
              <div className="mt-3 text-sm font-semibold">{label}</div>
              <p className="mt-1 text-xs leading-5 text-[#667368]">{description}</p>
            </button>
          ))}
        </section>

        <section className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-xl border border-[#174D36]/10 bg-white p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div><h2 className="text-base font-semibold">Lesson path</h2><p className="mt-0.5 text-xs text-[#718071]">{visibleLessons.length} practical lessons</p></div>
              <span className="rounded-full bg-[#F0F3EA] px-2.5 py-1 text-[10px] font-semibold text-[#45634A]">SELF-PACED</span>
            </div>
            <div className="space-y-2">
              {visibleLessons.map((lesson, index) => {
                const active = selected?.id === lesson.id;
                const done = completed.includes(lesson.id);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setSelectedId(lesson.id)}
                    className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${active ? 'border-[#5DAA57]/60 bg-[#F3F7EF]' : 'border-transparent bg-[#F8F8F3] hover:border-[#174D36]/15'}`}
                  >
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${done ? 'bg-[#DDEED8] text-[#28613A]' : active ? 'bg-[#174D36] text-white' : 'bg-[#EAEDE5] text-[#667368]'}`}>
                      {done ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-[#24372B]">{lesson.title}</span>
                      <span className="mt-1 block text-xs leading-5 text-[#718071]">{lesson.summary}</span>
                      <span className="mt-2 flex flex-wrap gap-2 text-[10px] font-medium uppercase tracking-wide text-[#718071]"><span>{lesson.level}</span><span>·</span><span>{lesson.duration}</span><span>·</span><span>{lesson.track}</span></span>
                    </span>
                    <ArrowRight className={`mt-1 h-4 w-4 shrink-0 ${active ? 'text-[#39834B]' : 'text-[#A4ADA1]'}`} />
                  </button>
                );
              })}
            </div>
          </div>

          {selected && (
            <article className="rounded-xl border border-[#174D36]/10 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-[#E8F0E4] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#315E3A]">{selected.track}</span>
                <span className="text-xs text-[#718071]">{selected.duration} · {selected.level}</span>
              </div>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#1B3425]">{selected.title}</h2>
              <p className="mt-2 text-sm leading-6 text-[#667368]">{selected.summary}</p>

              <div className="mt-6 rounded-lg bg-[#F6F7F1] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#315E3A]"><Target className="h-4 w-4" /> Learning objective</div>
                <p className="mt-2 text-sm leading-6 text-[#35463A]">{selected.objective}</p>
              </div>

              <div className="mt-5">
                <h3 className="text-sm font-semibold">Key concepts</h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {selected.concepts.map((concept) => <div key={concept} className="flex items-center gap-2 rounded-lg border border-[#174D36]/10 px-3 py-2 text-xs text-[#4C5E50]"><CheckCircle2 className="h-3.5 w-3.5 text-[#5DAA57]" />{concept}</div>)}
                </div>
              </div>

              <div className="mt-5 rounded-lg border border-[#D9E5D2] bg-[#F7FAF4] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#315E3A]"><Compass className="h-4 w-4" /> Try it in the lab</div>
                <p className="mt-2 text-sm leading-6 text-[#35463A]">{selected.experiment}</p>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#174D36]/10 pt-4">
                <p className="text-[11px] text-[#829083]">Progress is stored for this session only.</p>
                <button
                  type="button"
                  onClick={() => setCompleted((prev) => prev.includes(selected.id) ? prev.filter((id) => id !== selected.id) : [...prev, selected.id])}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${completed.includes(selected.id) ? 'border border-[#B9D2B1] bg-[#F2F7EF] text-[#315E3A]' : 'bg-[#174D36] text-white hover:bg-[#216343]'}`}
                >
                  <CheckCircle2 className="h-4 w-4" />{completed.includes(selected.id) ? 'Completed · Undo' : 'Mark lesson complete'}
                </button>
              </div>
            </article>
          )}
        </section>

          </>
        )}
      </div>
    </div>
  );
};
