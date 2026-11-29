import React, { useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';

type Lesson = {
  id: string;
  track: 'Foundations' | 'Simulation' | 'Autonomy' | 'Embedded' | 'Perception' | 'Control';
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

  {
    id: 'drive-kinematics',
    track: 'Foundations',
    title: 'Understand differential-drive kinematics',
    duration: '12 min',
    level: 'Beginner',
    summary: 'Relate left and right wheel motion to rover speed, turning rate, and curved paths.',
    objective: 'Predict the rover motion produced by equal, opposite, and unequal wheel velocities.',
    concepts: ['Wheel radius and track width', 'Linear velocity', 'Angular velocity', 'Instantaneous centre of rotation'],
    experiment: 'In manual mode, drive both wheels equally, then vary one side and compare the resulting path.',
  },
  {
    id: 'motor-drivers',
    track: 'Embedded',
    title: 'Motors, H-bridges, and PWM',
    duration: '14 min',
    level: 'Beginner',
    summary: 'See how a microcontroller command becomes controlled motor voltage and direction.',
    objective: 'Explain how an H-bridge changes motor direction and how PWM controls average motor drive.',
    concepts: ['Brushed DC motors', 'H-bridge switching', 'PWM duty cycle', 'Current and thermal limits'],
    experiment: 'Sketch a two-motor driver connection and identify the supply, logic, enable, and direction pins.',
  },
  {
    id: 'encoders-odometry',
    track: 'Embedded',
    title: 'Wheel encoders and odometry',
    duration: '16 min',
    level: 'Intermediate',
    summary: 'Convert encoder pulses into wheel travel and estimate the rover pose over time.',
    objective: 'Calculate wheel displacement from encoder counts and identify why odometry drifts.',
    concepts: ['Quadrature encoding', 'Counts per revolution', 'Distance per tick', 'Cumulative pose error'],
    experiment: 'Work through a wheel-count example, then compare the estimated path with a measured ground-truth path.',
  },
  {
    id: 'pid-motion',
    track: 'Control',
    title: 'Tune a PID speed controller',
    duration: '18 min',
    level: 'Intermediate',
    summary: 'Understand feedback control and the practical effect of proportional, integral, and derivative terms.',
    objective: 'Predict how P, I, and D gains affect rise time, steady-state error, overshoot, and noise sensitivity.',
    concepts: ['Setpoint and feedback', 'P / I / D terms', 'Saturation and windup', 'Sampling interval'],
    experiment: 'Change one gain at a time in a paper tuning exercise and record the expected response trade-offs.',
  },
  {
    id: 'imu-basics',
    track: 'Perception',
    title: 'Read an IMU: gyro and accelerometer',
    duration: '13 min',
    level: 'Intermediate',
    summary: 'Learn what inertial sensors measure and why raw readings are noisy and biased.',
    objective: 'Distinguish angular rate from linear acceleration and explain gravity’s effect on accelerometer data.',
    concepts: ['Gyroscope bias', 'Specific force', 'Sensor axes', 'Noise and calibration'],
    experiment: 'Design a stationary calibration routine and list which readings should average toward zero.',
  },
  {
    id: 'sensor-fusion',
    track: 'Perception',
    title: 'Fuse sensors for a better pose estimate',
    duration: '18 min',
    level: 'Advanced',
    summary: 'Combine wheel odometry and IMU measurements to reduce the weaknesses of either source alone.',
    objective: 'Explain complementary filtering and the role of prediction and correction in a Kalman filter.',
    concepts: ['Complementary filter', 'State estimate', 'Process and measurement noise', 'EKF intuition'],
    experiment: 'Draw a data-flow diagram showing wheel odometry prediction and IMU-based heading correction.',
  },
  {
    id: 'camera-vision',
    track: 'Perception',
    title: 'How crop and weed vision works',
    duration: '16 min',
    level: 'Intermediate',
    summary: 'Follow an image from camera capture through preprocessing, detection, and a field decision.',
    objective: 'Separate image classification, object detection, and segmentation by their outputs.',
    concepts: ['Image resolution', 'Bounding boxes', 'Segmentation masks', 'Lighting and occlusion'],
    experiment: 'Open Vision Lab and compare a detection result with the original scene; note one likely failure case.',
  },
  {
    id: 'dataset-training',
    track: 'Perception',
    title: 'Build a responsible vision dataset',
    duration: '15 min',
    level: 'Intermediate',
    summary: 'Learn annotation quality, data splits, class balance, and leakage in agricultural datasets.',
    objective: 'Design a train/validation/test split that avoids near-duplicate images leaking across sets.',
    concepts: ['Bounding-box annotation', 'Class imbalance', 'Data augmentation', 'Precision and recall'],
    experiment: 'Draft an annotation checklist for crop and weed images captured across different lighting and growth stages.',
  },
  {
    id: 'ros2-communication',
    track: 'Autonomy',
    title: 'ROS 2 nodes, topics, and messages',
    duration: '17 min',
    level: 'Intermediate',
    summary: 'Understand how modular robot software exchanges sensor data and motion commands.',
    objective: 'Map publishers, subscribers, topics, and message types in a small rover architecture.',
    concepts: ['Nodes', 'Topics and messages', 'QoS basics', 'Launch files'],
    experiment: 'Draw a ROS 2 graph connecting camera, localization, planner, controller, and motor interface nodes.',
  },
  {
    id: 'localization-mapping',
    track: 'Autonomy',
    title: 'Localization, mapping, and SLAM',
    duration: '19 min',
    level: 'Advanced',
    summary: 'Explore how a mobile robot estimates where it is and builds a representation of its surroundings.',
    objective: 'Distinguish localization, mapping, and simultaneous localization and mapping.',
    concepts: ['Coordinate frames', 'Landmarks', 'Occupancy grids', 'SLAM uncertainty'],
    experiment: 'Create a small occupancy-grid sketch and mark how a new obstacle observation changes the map.',
  },
  {
    id: 'navigation-algorithms',
    track: 'Autonomy',
    title: 'Compare A*, Dijkstra, and coverage planning',
    duration: '18 min',
    level: 'Advanced',
    summary: 'Compare shortest-path search with the row-by-row coverage patterns used in farming.',
    objective: 'Choose an appropriate planner for point-to-point travel versus complete field coverage.',
    concepts: ['Graph search', 'Heuristics', 'Cost maps', 'Boustrophedon coverage'],
    experiment: 'Plan a route between two field points, then design a separate pattern that covers every crop row.',
  },
  {
    id: 'embedded-architecture',
    track: 'Embedded',
    title: 'Design the rover microcontroller architecture',
    duration: '17 min',
    level: 'Advanced',
    summary: 'Separate time-critical firmware tasks from high-level navigation and user-interface work.',
    objective: 'Allocate motor control, encoder capture, sensor polling, and communications to suitable tasks.',
    concepts: ['ESP32 task scheduling', 'Interrupts', 'UART / I2C / SPI', 'Watchdog timers'],
    experiment: 'Draft a firmware task table with each task’s trigger, frequency, priority, and failure response.',
  },
  {
    id: 'power-budget',
    track: 'Embedded',
    title: 'Power systems and runtime budgeting',
    duration: '13 min',
    level: 'Intermediate',
    summary: 'Estimate energy demand from motors, compute, sensors, and conversion losses.',
    objective: 'Calculate a first-pass battery capacity estimate and identify peak-current constraints.',
    concepts: ['Voltage and current', 'Watt-hours', 'DC-DC conversion', 'Battery protection'],
    experiment: 'Build a load table for the rover and estimate mission runtime using average power and usable battery energy.',
  },
  {
    id: 'safety-engineering',
    track: 'Control',
    title: 'Engineer fail-safe rover behavior',
    duration: '14 min',
    level: 'Intermediate',
    summary: 'Design layered safety responses for lost communication, sensor faults, and physical hazards.',
    objective: 'Distinguish a warning, controlled stop, emergency stop, and fault recovery procedure.',
    concepts: ['Fail-safe states', 'E-stop latching', 'Watchdogs', 'Fault detection and recovery'],
    experiment: 'Create a fault-response matrix for blocked wheels, stale sensor data, low battery, and lost command link.',
  },
  {
    id: 'field-validation',
    track: 'Control',
    title: 'Validate a robot beyond the simulator',
    duration: '16 min',
    level: 'Advanced',
    summary: 'Plan repeatable tests that compare simulation assumptions with measurements from a physical rover.',
    objective: 'Define measurable acceptance criteria and explain sim-to-real gaps.',
    concepts: ['Test cases', 'Ground truth', 'Repeatability', 'Model limitations'],
    experiment: 'Write a short test protocol for straight-line travel, turning radius, obstacle stopping distance, and emergency stop.',
  },
];

const TRACKS = [
  { id: 'All', label: 'All lessons', description: 'A guided path from rover basics to autonomous field work.', icon: BookOpen },
  { id: 'Foundations', label: 'Foundations', description: 'Learn the rover, sensors, and agricultural robotics vocabulary.', icon: Sprout },
  { id: 'Simulation', label: 'Simulation', description: 'Experiment with collisions, field conditions, and navigation.', icon: Mountain },
  { id: 'Autonomy', label: 'Autonomy', description: 'Understand perception, planning, embedded control, and safety.', icon: Bot },
  { id: 'Embedded', label: 'Embedded', description: 'Connect microcontrollers, motor drivers, firmware, and power systems.', icon: Cpu },
  { id: 'Perception', label: 'Perception', description: 'Work with IMUs, sensor fusion, camera vision, and datasets.', icon: Compass },
  { id: 'Control', label: 'Control & Safety', description: 'Learn feedback control, fail-safe behavior, and real-world validation.', icon: ShieldCheck },
] as const;

export const LearnExploreView: React.FC = () => {
  const [track, setTrack] = useState<(typeof TRACKS)[number]['id']>('All');
  const [selectedId, setSelectedId] = useState('rover-anatomy');
  const [completed, setCompleted] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem('weeding-rover-learning-progress-v1');
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string' && LESSONS.some((lesson) => lesson.id === id)) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('weeding-rover-learning-progress-v1', JSON.stringify(completed));
    } catch (error) {
      console.warn('[Weeding Rover] Could not save learning progress:', error);
    }
  }, [completed]);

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

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
                <p className="text-[11px] text-[#829083]">Progress is saved in this browser on this device.</p>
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


        <section className="rounded-xl border border-[#174D36]/10 bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#5B805E]">Keep exploring</div>
              <h2 className="mt-1 text-lg font-semibold text-[#1B3425]">Learn from the real project</h2>
              <p className="mt-1 max-w-xl text-sm leading-6 text-[#718071]">Explore the source code, inspect the robotics model resources, and follow the engineering work behind this learning lab.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="https://github.com/BayazidHabibSiddikee" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#174D36] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#216343] focus:outline-none focus:ring-2 focus:ring-[#5DAA57] focus:ring-offset-2">
                <Bot className="h-4 w-4" /> GitHub profile
              </a>
              <a href="https://huggingface.co/bayazidhs04" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#174D36]/15 bg-[#F6F7F1] px-4 py-2 text-sm font-semibold text-[#315E3A] transition-colors hover:bg-[#E8F0E4] focus:outline-none focus:ring-2 focus:ring-[#5DAA57] focus:ring-offset-2">
                <Cpu className="h-4 w-4" /> Hugging Face
              </a>
            </div>
          </div>
          <div className="mt-4 border-t border-[#174D36]/10 pt-3">
            <a href="https://github.com/BayazidHabibSiddikee/Semi-Autonomous-Weeding-Robot" target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-[#4B8052] underline-offset-4 hover:underline">View this rover's source repository →</a>
          </div>
        </section>

        <section className="grid gap-3 md:grid-cols-3">
          <div className="flex gap-3 rounded-xl border border-[#174D36]/10 bg-white/70 p-4"><Gauge className="h-5 w-5 shrink-0 text-[#4B8B53]" /><div><div className="text-sm font-semibold">Experiment, don't just read</div><p className="mt-1 text-xs leading-5 text-[#718071]">Each lesson points to a practical action in the simulator.</p></div></div>
          <div className="flex gap-3 rounded-xl border border-[#174D36]/10 bg-white/70 p-4"><ShieldCheck className="h-5 w-5 shrink-0 text-[#4B8B53]" /><div><div className="text-sm font-semibold">Understand safe behavior</div><p className="mt-1 text-xs leading-5 text-[#718071]">Collision holds, E-stop, and crop protection are treated as core concepts.</p></div></div>
          <div className="flex gap-3 rounded-xl border border-[#174D36]/10 bg-white/70 p-4"><Cpu className="h-5 w-5 shrink-0 text-[#4B8B53]" /><div><div className="text-sm font-semibold">Bridge software and hardware</div><p className="mt-1 text-xs leading-5 text-[#718071]">Build intuition for embedded controllers, sensors, and autonomy architecture.</p></div></div>
        </section>
      </div>
    </div>
  );
};
