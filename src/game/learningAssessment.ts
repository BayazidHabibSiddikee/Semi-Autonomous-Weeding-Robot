export type AssessmentQuestion = {
  prompt: string;
  choices: readonly string[];
  correct: number;
  explanation: string;
};
export type LearningAssessment = {
  minCareerLevel: number;
  prerequisites: readonly string[];
  questions: readonly AssessmentQuestion[];
};

/** Local learning checks. These results never authorize wallet or career changes. */
export const LEARNING_ASSESSMENTS: Record<string, LearningAssessment> = {
  'rover-anatomy': {
    minCareerLevel: 1, prerequisites: [], questions: [
      { prompt:'A rover has a working camera but cannot move. Which subsystem should you inspect first?',
        choices:['The drivetrain and its power supply','The crop classifier labels','The map color palette'], correct:0,
        explanation:'The drivetrain needs power and a motor command to produce motion.' },
      { prompt:'Why does adding a heavy battery high on the chassis affect stability?',
        choices:['It always increases traction without a trade-off','It raises the center of mass and can increase tipping risk','It changes the camera resolution'], correct:1,
        explanation:'A higher center of mass reduces the margin before a rover tips on a slope.' },
    ],
  },
  'field-sensing': {
    minCareerLevel: 1, prerequisites: ['rover-anatomy'], questions: [
      { prompt:'A camera labels a plant as a weed. What can a range sensor add?',
        choices:['The plant species with certainty','The distance to a nearby surface','The exact future weather'], correct:1,
        explanation:'A range sensor estimates distance. It does not identify a plant species by itself.' },
      { prompt:'A camera misses weeds in deep shade. What is a useful next test?',
        choices:['Test more labeled shade images and compare errors','Assume the camera is correct because it worked in sunlight','Remove all test labels'], correct:0,
        explanation:'Testing representative lighting reveals whether errors increase under shade.' },
    ],
  },
  'collision-basics': {
    minCareerLevel: 1, prerequisites: ['rover-anatomy'], questions: [
      { prompt:'A rover moves past a thin stone between two clear endpoints. What should the simulator check?',
        choices:['Only the final center point','The swept footprint along the movement','Only the starting battery level'], correct:1,
        explanation:'The body can intersect an obstacle between two clear endpoints.' },
      { prompt:'A rover has a 0.3 m clearance radius. A stone has a 0.1 m radius. What center separation avoids overlap?',
        choices:['More than 0.4 m','More than 0.2 m','Exactly 0.1 m'], correct:0,
        explanation:'For circular footprints, add the radii. A further margin can account for uncertainty.' },
    ],
  },
  'motor-control-basics': {
    minCareerLevel: 1, prerequisites: ['rover-anatomy'], questions: [
      { prompt:'The target wheel speed is 1.0 m/s and the encoder estimates 0.7 m/s. What is target minus measured speed?',
        choices:['−0.3 m/s','0.3 m/s','1.7 m/s'], correct:1,
        explanation:'The error is 1.0 − 0.7 = 0.3 m/s.' },
      { prompt:'Why measure speed when a motor command is already set?',
        choices:['A load or slope can change actual speed','The command guarantees the same speed on every surface','Encoders measure crop color'], correct:0,
        explanation:'Feedback helps the controller respond to changes in load and terrain.' },
    ],
  },
  'farm-water-budget': {
    minCareerLevel: 1, prerequisites: ['rover-anatomy'], questions: [
      { prompt:'You have 60 L of water. Two zones need 20 L and 30 L. How much remains after both?',
        choices:['10 L','30 L','50 L'], correct:0,
        explanation:'The two zones use 50 L, leaving 10 L.' },
      { prompt:'Two plots have similar crops, but one is already wet. What should you check before watering?',
        choices:['Whether the wetter plot can receive all the water','Root-zone moisture and each crop’s water needs','Only the color of the irrigation equipment'], correct:1,
        explanation:'Moisture and crop needs help avoid unnecessary watering and crop stress.' },
    ],
  },
  'path-planning': {
    minCareerLevel: 2, prerequisites: ['field-sensing','collision-basics'], questions: [
      { prompt:'A short route passes too close to a rock. What should a planner do?',
        choices:['Prefer a route with sufficient clearance','Ignore the rock because the route is shorter','Increase the rover’s speed near the rock'], correct:0,
        explanation:'A route must accommodate the rover footprint and an appropriate clearance margin.' },
      { prompt:'A new obstacle blocks the next waypoint. What is the appropriate response?',
        choices:['Continue using the old route','Stop safely and replan around the obstacle','Delete the obstacle from the map'], correct:1,
        explanation:'Updating the map and replanning prevents the controller from following an unsafe route.' },
    ],
  },
  'autonomy-stack': {
    minCareerLevel: 2, prerequisites: ['path-planning'], questions: [
      { prompt:'Which sequence best describes an autonomy loop?',
        choices:['Actuation, advertising, storage','Perception, planning, control, safety checks','Battery charging, crop sale, shutdown'], correct:1,
        explanation:'Perception informs a plan, and control executes it under safety supervision.' },
      { prompt:'The planner requests forward motion but a safety check detects an obstacle. Which should prevail?',
        choices:['The safety stop','The original forward request','Whichever command arrived last'], correct:0,
        explanation:'The safety supervisor must be able to stop motion independently of the planner.' },
    ],
  },
  'embedded-control': {
    minCareerLevel: 2, prerequisites: ['autonomy-stack'], questions: [
      { prompt:'What is the purpose of a motor watchdog?',
        choices:['To keep the last command running forever','To stop or enter a safe state if commands stop arriving','To classify camera images'], correct:1,
        explanation:'A watchdog detects missing expected updates and can force a safe state.' },
      { prompt:'Where should an emergency stop be able to act?',
        choices:['Only in the high-level mission screen','At the motor safety layer independently of mission software','Only after a route finishes'], correct:1,
        explanation:'An independent safety path can stop motion even if mission software fails.' },
    ],
  },
  'vision-dataset-basics': {
    minCareerLevel: 3, prerequisites: ['field-sensing'], questions: [
      { prompt:'Which split best tests generalization across fields?',
        choices:['Put near-identical frames in both training and testing','Hold out images from separate fields or recording sessions','Use only the easiest images for testing'], correct:1,
        explanation:'Separating collection sessions reduces leakage from near-duplicate images.' },
      { prompt:'A dataset has many crop images and very few weed images. What should you do?',
        choices:['Collect representative labeled weed examples and inspect class balance','Report overall accuracy alone','Remove all weed examples'], correct:0,
        explanation:'Class balance and per-class metrics matter when weeds are rare.' },
    ],
  },
  'hf-model-evaluation': {
    minCareerLevel: 3, prerequisites: ['vision-dataset-basics'], questions: [
      { prompt:'A detector finds 8 real weeds and incorrectly flags 2 crops. What is its precision for weed detections?',
        choices:['80%','20%','100%'], correct:0,
        explanation:'Precision is true positives divided by all positive predictions, so 8 ÷ 10 = 80%.' },
      { prompt:'A model scores well on one sample. What should happen before field deployment?',
        choices:['Deploy immediately at full speed','Evaluate held-out field data, errors, latency and license terms','Use the confidence score as a safety guarantee'], correct:1,
        explanation:'A single prediction cannot establish accuracy, latency or suitability for deployment.' },
    ],
  },
};

export function canAssessLesson(id: string, mastered: readonly string[], careerLevel: number): boolean {
  if (!Object.hasOwn(LEARNING_ASSESSMENTS, id)) return false;
  const lesson = LEARNING_ASSESSMENTS[id];
  return Boolean(lesson && careerLevel >= lesson.minCareerLevel && lesson.prerequisites.every(p => mastered.includes(p)));
}

/** Drop unknown or out-of-order records from local storage. */
export function normalizeMastery(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const pending = new Set(raw.filter((id): id is string => typeof id === 'string' && Object.hasOwn(LEARNING_ASSESSMENTS,id)));
  const result: string[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of pending) {
      if (LEARNING_ASSESSMENTS[id].prerequisites.every(p => result.includes(p))) {
        result.push(id); pending.delete(id); changed = true;
      }
    }
  }
  return result;
}

export type LearningLabTarget = 'studio' | 'vision' | 'navigation' | 'control-center' | 'game' | 'models';
export const LEARNING_LAB_TARGETS: Record<string, { target: LearningLabTarget; label: string }> = {
  'rover-anatomy': { target:'studio', label:'Robot Studio' },
  'field-sensing': { target:'vision', label:'Vision Lab' },
  'collision-basics': { target:'navigation', label:'Engineering Lab' },
  'motor-control-basics': { target:'studio', label:'Robot Studio' },
  'farm-water-budget': { target:'game', label:'Farm World' },
  'path-planning': { target:'navigation', label:'Engineering Lab' },
  'autonomy-stack': { target:'navigation', label:'Engineering Lab' },
  'embedded-control': { target:'control-center', label:'Control Center' },
  'vision-dataset-basics': { target:'models', label:'Model Lab' },
  'hf-model-evaluation': { target:'models', label:'Model Lab' },
};
