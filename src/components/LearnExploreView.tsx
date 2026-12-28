import { observeHints, unlockedHints, unlockHint } from '../services/hintUnlocks';
import React, { useEffect, useMemo, useState } from 'react';
import { LEARNING_RESOURCES } from '../game/learningResources';
import { CareerWorkshopPanel } from './CareerWorkshopPanel';
import { LearningResourceLibrary } from './LearningResourceLibrary';
import { LessonAssessment } from './LessonAssessment';
import { canAssessLesson, normalizeMastery, LEARNING_ASSESSMENTS, LEARNING_LAB_TARGETS, type LearningLabTarget } from '../game/learningAssessment';
import { LearningDisplayAd } from './LearningDisplayAd';
import { isRewardedHintAdConfigured } from '../services/rewardedHintAdService';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  Gauge,
  Leaf,
  LockKeyhole,
  Mountain,
  ShieldCheck,
  Sprout,
  Target,
  Trophy,
} from 'lucide-react';
import { UserLeaderboardPanel } from './UserLeaderboardPanel';
import { careerEconomyStore } from '../services/careerEconomyService';

type Lesson = {
  id: string;
  track: 'Foundations' | 'Simulation' | 'Autonomy' | 'Machine Learning' | 'Electronics';
  title: string;
  duration: string;
  level: string;
  summary: string;
  objective: string;
  concepts: string[];
  experiment: string;
  resourceLabel?: string;
  resourceUrl?: string;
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
    resourceLabel: 'OpenCV image processing tutorials',
    resourceUrl: 'https://docs.opencv.org/4.13.0/d2/d96/tutorial_py_table_of_contents_imgproc.html',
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
  {
    id: 'vision-dataset-basics', track: 'Machine Learning', title: 'Build a useful crop and weed dataset', duration: '12 min', level: 'Beginner',
    summary: 'Learn how labels, lighting, camera angle, and class balance affect a vision model.',
    objective: 'Identify dataset gaps that can cause missed weeds or false crop detections.',
    concepts: ['Image labels', 'Train and test splits', 'Class balance', 'Lighting variation'],
    experiment: 'Compare crop and weed samples under bright, shaded, and muddy conditions. Record missing cases before selecting a model.',
    resourceLabel: 'Hugging Face computer vision course',
    resourceUrl: 'https://huggingface.co/learn/computer-vision-course/en/unit0/welcome/welcome',
  },
  {
    id: 'hf-model-evaluation', track: 'Machine Learning', title: 'Evaluate a model before using it', duration: '15 min', level: 'Intermediate',
    summary: 'Run an approved model on sample data and inspect errors, latency, and license details.',
    objective: 'Explain why one benchmark score cannot guarantee real-field performance.',
    concepts: ['Model card and license', 'Precision and recall', 'Confusion matrix', 'Latency and hardware limits'],
    experiment: 'In Model Lab, run one labeled sample through a Hugging Face classification or detection model. Record its prediction, score, and round-trip time, then compare the result with the known label. One sample is not an accuracy test.',
    resourceLabel: 'Hugging Face learning courses',
    resourceUrl: 'https://huggingface.co/learn',
  },
  {
    id: 'motor-control-basics', track: 'Electronics', title: 'Tune a motor without guesswork', duration: '12 min', level: 'Intermediate',
    summary: 'Connect motor commands to measured speed and understand feedback control.',
    objective: 'Describe how encoder feedback helps a rover follow a target speed.',
    concepts: ['PWM command', 'Encoder ticks', 'Target and measured speed', 'PID response'],
    experiment: 'Change a target wheel speed in the simulator and compare the response with feedback enabled and disabled.',
  },
  {
    id: 'farm-water-budget', track: 'Foundations', title: 'Spend water where it helps most', duration: '9 min', level: 'Beginner',
    summary: 'Explore how soil moisture, crop needs, and limited resources shape irrigation choices.',
    objective: 'Choose an irrigation schedule and explain its trade-off between crop health and operating cost.',
    concepts: ['Soil moisture', 'Water reserve', 'Crop stress', 'Operating budget'],
    experiment: 'Compare two watering schedules in the farm simulation and note crop health and remaining Farm Coins.',
  },
];

const TRACKS = [
  { id: 'All', label: 'All lessons', description: 'A guided path from rover basics to autonomous field work.', icon: BookOpen },
  { id: 'Foundations', label: 'Foundations', description: 'Learn the rover, sensors, and agricultural robotics vocabulary.', icon: Sprout },
  { id: 'Simulation', label: 'Simulation', description: 'Experiment with collisions, field conditions, and navigation.', icon: Mountain },
  { id: 'Autonomy', label: 'Autonomy', description: 'Understand perception, planning, embedded control, and safety.', icon: Bot },
  { id: 'Machine Learning', label: 'Machine learning', description: 'Learn datasets, model limits, and safe evaluation before deployment.', icon: Cpu },
  { id: 'Electronics', label: 'Electronics', description: 'Connect motors, sensors, and feedback to robot behavior.', icon: Gauge },
] as const;

const PLAYLISTS = [
  {
    id: 'field-vision-ml',
    requiredCareerLevel: 3,
    title: 'Field Vision & Machine Learning',
    level: 'Beginner → Intermediate',
    summary: 'Go from a labeled crop dataset to a first real model trial, then learn what the result can and cannot tell you.',
    lessonIds: ['rover-anatomy', 'field-sensing', 'vision-dataset-basics', 'hf-model-evaluation'],
    lab: 'Try a public vision model in Model Lab with your own labeled field images. Compare model output and latency; a few examples are a learning check, not proof of field readiness.',
    opensModelLab: true,
  },
  {
    id: 'robotics-autonomy',
    requiredCareerLevel: 2,
    title: 'Robotics, ROS 2 & Autonomy',
    level: 'Beginner → Advanced',
    summary: 'Build the mental model for sensors, robot software, motion planning, and safe control.',
    lessonIds: ['rover-anatomy', 'field-sensing', 'collision-basics', 'path-planning', 'autonomy-stack', 'embedded-control'],
    lab: 'Run the matching rover, vision, and navigation experiments in AgriFarma. Keep perception, planning, actuation, and the safety stop as separate layers.',
    opensModelLab: false,
  },
  {
    id: 'engineering-farm-systems',
    requiredCareerLevel: 1,
    title: 'Engineering a Farm Robot',
    level: 'Beginner → Intermediate',
    summary: 'Connect mechanical design and power limits to farm decisions, weather, and operating costs.',
    lessonIds: ['rover-anatomy', 'collision-basics', 'motor-control-basics', 'farm-water-budget'],
    lab: 'Change the rover design and regional conditions in the engineering lab, then compare torque, battery, and irrigation estimates. These are simulation estimates, not calibrated field guarantees.',
    opensModelLab: false,
  },
] as const;

const LEARNING_PROGRESS_KEY = 'agrifarma_learning_progress_v1';
const MASTERY_KEY = 'agrifarma_learning_mastery_v1';
const LESSON_HINTS: Record<string, string> = {
  'rover-anatomy': 'Start with the chassis and wheelbase: every sensor and tool needs a stable mounting point.',
  'field-sensing': 'A camera classifies appearance; a range sensor measures distance. Use both to reduce uncertainty.',
  'collision-basics': 'Check the rover’s full footprint along the whole movement, then plan a safe reverse path.',
  'path-planning': 'Keep a clearance margin around obstacles and crop rows before optimizing route length.',
  'autonomy-stack': 'Trace the chain in order: sensor → perception → planner → controller → safety check.',
  'embedded-control': 'Keep the emergency stop and motor watchdog below mission software, so they can stop motion independently.',
  'vision-dataset-basics': 'Include difficult examples and keep test images separate from model training data.',
  'hf-model-evaluation': 'Check the model license and revision first; inspect false positives and false negatives, not confidence alone.',
  'motor-control-basics': 'Compare commanded speed with encoder-measured speed; feedback corrects the gap.',
  'farm-water-budget': 'Water the driest crop zone first, then compare crop health against the remaining budget.',
};



function loadCompletedLessons(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(LEARNING_PROGRESS_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string' && LESSONS.some((lesson) => lesson.id === id)) : [];
  } catch {
    return [];
  }
}

function loadMastery(): string[] {
  try { return normalizeMastery(JSON.parse(localStorage.getItem(MASTERY_KEY) ?? '[]')); }
  catch { return []; }
}

export const LearnExploreView: React.FC<{ startWithWorkshops?: boolean; onOpenModelLab: () => void; onOpenLab: (target: LearningLabTarget) => void }> = ({ startWithWorkshops, onOpenModelLab, onOpenLab }) => {
  const [careerLevel, setCareerLevel] = useState(() => careerEconomyStore.getSnapshot().career.careerLevel);
  useEffect(() => careerEconomyStore.subscribe(() => setCareerLevel(careerEconomyStore.getSnapshot().career.careerLevel)), []);
  const [track, setTrack] = useState<(typeof TRACKS)[number]['id']>('All');
  const [selectedId, setSelectedId] = useState('rover-anatomy');
  const [mastered, setMastered] = useState<string[]>(loadMastery);
  const [completed, setCompleted] = useState<string[]>(loadCompletedLessons);
  const [viewMode, setViewMode] = useState<'lessons' | 'playlists' | 'resources' | 'workshops' | 'leaderboard'>(startWithWorkshops ? 'workshops' : 'lessons');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<(typeof PLAYLISTS)[number]['id']>('engineering-farm-systems');
  const [hintRewards, setHintRewards] = useState<string[]>(() => unlockedHints('lesson'));
  useEffect(() => observeHints(() => setHintRewards(unlockedHints('lesson'))), []);
  const [hintBusy, setHintBusy] = useState(false);
  const [hintMessage, setHintMessage] = useState('');

  const visibleLessons = useMemo(
    () => track === 'All' ? LESSONS : LESSONS.filter((lesson) => lesson.track === track),
    [track]
  );
  const selected = visibleLessons.find((lesson) => lesson.id === selectedId) ?? visibleLessons[0];
  const progress = Math.round((mastered.length / LESSONS.length) * 100);
  const markMastered = (id: string) => {
    setMastered(previous => {
      if (!canAssessLesson(id, previous, careerLevel)) return previous;
      const next = normalizeMastery([...previous, id]);
      try { localStorage.setItem(MASTERY_KEY, JSON.stringify(next)); } catch { /* Keep session progress. */ }
      return next;
    });
  };
  const nextLesson = Object.keys(LEARNING_ASSESSMENTS).find(id => !mastered.includes(id) && canAssessLesson(id, mastered, careerLevel));

  const toggleLessonComplete = (lessonId: string) => {
    setCompleted((previous) => {
      const next = previous.includes(lessonId) ? previous.filter((id) => id !== lessonId) : [...previous, lessonId];
      try { localStorage.setItem(LEARNING_PROGRESS_KEY, JSON.stringify(next)); } catch { /* Continue without saved progress if storage is unavailable. */ }
      return next;
    });
  };

  const unlockLessonHint = async (lessonId: string) => {
    if (hintBusy || hintRewards.includes(lessonId)) return;
    setHintBusy(true);
    setHintMessage('');
    try {
      await unlockHint('lesson', lessonId);
      setHintMessage('');
    } catch (error) {
      setHintMessage(error instanceof Error ? error.message : 'The ad did not complete; no hint was used.');
    } finally { setHintBusy(false); }
  };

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
                <span>Knowledge checks mastered</span><span className="font-mono">{mastered.length}/{LESSONS.length}</span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-[#A8D98C] transition-all" style={{ width: progress + '%' }} />
              </div>
              <div className="mt-2 text-right text-xs text-emerald-100">{progress}% completed</div>
            </div>
          </div>
        </section>

        {/* View Mode Toggle Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#174D36]/10 pb-3">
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
            onClick={() => setViewMode('playlists')}
            aria-pressed={viewMode === 'playlists'}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-all ${viewMode === 'playlists' ? 'bg-[#174D36] text-white border-[#174D36] shadow-sm' : 'bg-white text-[#17211D] border-[#174D36]/15 hover:border-[#174D36]/30'}`}
          >
            Learning playlists
          </button>
          <button type="button" onClick={() => setViewMode('workshops')} aria-pressed={viewMode === 'workshops'}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border ${viewMode === 'workshops' ? 'bg-[#174D36] text-white' : 'bg-white text-[#17211D]'}`}>
            Career workshops
          </button>
          <button type="button" onClick={() => setViewMode('resources')} aria-pressed={viewMode === 'resources'}
            className={`px-4 py-2 text-xs font-semibold rounded-lg border ${viewMode === 'resources' ? 'bg-[#174D36] text-white' : 'bg-white text-[#17211D]'}`}>
            Resource library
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

        {viewMode === 'workshops' ? (
          <CareerWorkshopPanel careerLevel={careerLevel} onOpenLab={onOpenLab} />
        ) : viewMode === 'leaderboard' ? (
          <UserLeaderboardPanel onLogEvent={(msg) => console.log(msg)} />
        ) : viewMode === 'resources' ? (
          <LearningResourceLibrary onOpenLesson={id => { setTrack('All'); setSelectedId(id); setViewMode('lessons'); }} />
        ) : viewMode === 'playlists' ? (
          <section className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]" aria-label="Guided learning playlists">
            <div className="space-y-2">
              {[...PLAYLISTS].sort((a, b) => a.requiredCareerLevel - b.requiredCareerLevel).map((playlist, index) => {
                const unlocked = careerLevel >= playlist.requiredCareerLevel;
                return <button key={playlist.id} type="button" onClick={() => unlocked && setSelectedPlaylistId(playlist.id)} disabled={!unlocked} aria-pressed={selectedPlaylistId === playlist.id} className={`w-full rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-65 ${selectedPlaylistId === playlist.id ? 'border-[#5DAA57]/60 bg-white ring-1 ring-[#5DAA57]/20' : 'border-[#174D36]/10 bg-white/65 hover:bg-white'}`}>
                  <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#66806A]">{!unlocked && <LockKeyhole className="h-3 w-3" />} Playlist {index + 1} · {playlist.level} · {unlocked ? `Career level ${playlist.requiredCareerLevel}+` : `Unlocks at career level ${playlist.requiredCareerLevel}`}</span>
                  <span className="mt-1 block text-sm font-semibold text-[#24372B]">{playlist.title}</span>
                  <span className="mt-1 block text-xs leading-5 text-[#718071]">{playlist.summary}</span>
                </button>;
              })}
            </div>
            {PLAYLISTS.filter((playlist) => playlist.id === selectedPlaylistId).map((playlist) => {
              const playlistLessons = playlist.lessonIds.map((id) => LESSONS.find((lesson) => lesson.id === id)).filter((lesson): lesson is Lesson => Boolean(lesson));
              const completedCount = playlist.lessonIds.filter((id) => mastered.includes(id)).length;
              const lessonOrder: readonly string[] = playlist.lessonIds;
              const resources = LEARNING_RESOURCES.filter(resource => lessonOrder.includes(resource.lessonId))
                .slice().sort((a,b) => lessonOrder.indexOf(a.lessonId) - lessonOrder.indexOf(b.lessonId));
              return (
                <article key={playlist.id} className="rounded-xl border border-[#174D36]/10 bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><span className="rounded-full bg-[#E8F0E4] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#315E3A]">{playlist.level}</span><h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#1B3425]">{playlist.title}</h2></div>
                    <span className="text-xs font-mono text-[#526457]">{completedCount}/{playlist.lessonIds.length} mastered</span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-[#667368]">{playlist.summary}</p>
                  <h3 className="mt-6 text-sm font-semibold text-[#24372B]">Follow the steps</h3>
                  <ol className="mt-2 space-y-2">{playlistLessons.map((lesson, index) => {
                    const done = mastered.includes(lesson.id);
                    const previousDone = playlistLessons.slice(0,index).every(item => mastered.includes(item.id));
                    const unlocked = done || (previousDone && canAssessLesson(lesson.id, mastered, careerLevel));
                    return <li key={`${playlist.id}-${lesson.id}`} className="flex items-start gap-3 rounded-lg bg-[#F8F8F3] p-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F0E4] text-xs font-semibold text-[#315E3A]">{done ? <CheckCircle2 className="h-4 w-4" /> : index + 1}</span>
                      <div className="min-w-0"><span className="block text-sm font-semibold text-[#24372B]">{lesson.title}</span>
                        <span className="mt-1 block text-xs leading-5 text-[#718071]">{lesson.objective}</span>
                        <button type="button" disabled={!unlocked} onClick={() => { setTrack('All'); setSelectedId(lesson.id); setViewMode('lessons'); }}
                          className="mt-1 text-xs font-semibold text-[#174D36] underline underline-offset-2 disabled:opacity-50">
                          {done ? 'Review lesson' : unlocked ? 'Open lesson' : 'Locked · complete previous steps'}
                        </button>
                      </div>
                    </li>;
                  })}</ol>
                  <h3 className="mt-6 text-sm font-semibold text-[#24372B]">Curated resources</h3>
                  <ul className="mt-2 space-y-2">{resources.map((resource) => <li key={resource.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#174D36]/10 px-3 py-2"><a href={resource.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-[#174D36] underline underline-offset-2">{resource.title}<span className="sr-only"> (opens in a new tab)</span></a><span className="text-[10px] uppercase tracking-wide text-[#718071]">{resource.author} · {resource.format}</span></li>)}</ul>
                  <div className="mt-5 rounded-lg border border-[#D9E5D2] bg-[#F7FAF4] p-4"><h3 className="text-xs font-semibold uppercase tracking-wider text-[#315E3A]">Apply it in AgriFarma</h3><p className="mt-2 text-sm leading-6 text-[#35463A]">{playlist.lab}</p>{playlist.opensModelLab && <button type="button" onClick={onOpenModelLab} className="mt-3 rounded-lg bg-[#174D36] px-4 py-2 text-xs font-semibold text-white hover:bg-[#216343]">Open Model Lab</button>}</div>
                </article>
              );
            })}
          </section>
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
                {LEARNING_LAB_TARGETS[selected.id] && <button type="button" onClick={() => onOpenLab(LEARNING_LAB_TARGETS[selected.id].target)}
                  className="mt-3 rounded-lg bg-[#174D36] px-3 py-2 text-xs font-semibold text-white">Open {LEARNING_LAB_TARGETS[selected.id].label}</button>}
              </div>

              {selected.resourceUrl && selected.resourceLabel && (
                <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-900"><BookOpen className="h-4 w-4" /> Study resource</div>
                  <a href={selected.resourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-sky-900 underline decoration-sky-400 underline-offset-2 hover:text-sky-700">
                    {selected.resourceLabel}<ArrowRight className="h-3.5 w-3.5" />
                  </a>
                  <p className="mt-1 text-xs leading-5 text-sky-900/75">External learning material. Model Lab runs one sample; aggregate evaluation and robot deployment need additional validation.</p>
                </div>
              )}

              <LessonAssessment key={selected.id} lessonId={selected.id} mastered={mastered} careerLevel={careerLevel} onMastered={markMastered}
                lessonTitles={Object.fromEntries(LESSONS.map(lesson => [lesson.id, lesson.title]))}
                onOpenLesson={id => { setTrack('All'); setSelectedId(id); }} />
              {mastered.includes(selected.id) && nextLesson && <button type="button"
                onClick={() => { setTrack('All'); setSelectedId(nextLesson); }}
                className="mt-3 text-sm font-semibold text-[#174D36] underline">Continue to next available lesson</button>}

              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-900"><ShieldCheck className="h-4 w-4" /> Optional one-ad hint</div>
                {hintRewards.includes(selected.id) ? (
                  <p className="mt-2 text-sm leading-6 text-amber-950">{LESSON_HINTS[selected.id]}</p>
                ) : (
                  <>
                    <p className="mt-2 text-sm leading-6 text-amber-950">Choose whether to watch one rewarded ad to reveal one hint. You can skip it and solve the experiment yourself.</p>
                    <button type="button" disabled={!isRewardedHintAdConfigured() || hintBusy} onClick={() => void unlockLessonHint(selected.id)} className="mt-3 rounded-lg bg-amber-900 px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                      {hintBusy ? 'Waiting for ad…' : isRewardedHintAdConfigured() ? 'Watch ad for one hint' : 'Rewarded ads not configured'}
                    </button>
                  </>
                )}
                {hintMessage && <p role="status" className="mt-2 text-xs text-amber-950">{hintMessage}</p>}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#174D36]/10 pt-4">
                <p className="text-[11px] text-[#829083]">Reading and knowledge checks are saved on this device.</p>
                <button
                  type="button"
                  onClick={() => toggleLessonComplete(selected.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${completed.includes(selected.id) ? 'border border-[#B9D2B1] bg-[#F2F7EF] text-[#315E3A]' : 'bg-[#174D36] text-white hover:bg-[#216343]'}`}
                >
                  <CheckCircle2 className="h-4 w-4" />{completed.includes(selected.id) ? 'Read · Undo' : 'Mark as read'}
                </button>
              </div>
            </article>
          )}
        </section>

          </>
        )}
        <LearningDisplayAd />
      </div>
    </div>
  );
};
