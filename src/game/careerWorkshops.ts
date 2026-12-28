import type { LearningLabTarget } from './learningAssessment';

type Control = { label: string; min: number; max: number; step: number; initial: number; unit: string };
type Metric = { label: string; value: string };
type Result = { metrics: Metric[]; passed: boolean; feedback: string };
export type CareerWorkshop = {
  level: number; title: string; brief: string; formula: string; controls: Control[];
  target: LearningLabTarget; evaluate: (values: number[]) => Result;
};
const control = (label: string, min: number, max: number, step: number, initial: number, unit: string): Control =>
  ({ label,min,max,step,initial,unit });
const metric = (label: string, value: number, unit: string, digits = 1): Metric =>
  ({ label, value: value.toFixed(digits) + ' ' + unit });
const result = (metrics: Metric[], passed: boolean, success: string, retry: string): Result =>
  ({ metrics,passed,feedback:passed ? success : retry });

export const CAREER_WORKSHOPS: readonly CareerWorkshop[] = [
  {
    level:1,title:'Plan the first watering',target:'game',
    brief:'Two beds need at least 20 L and 30 L respectively. Allocate at most 60 L in total.',
    formula:'Remaining water = 60 L − water for both beds.',
    controls:[control('Bed A',0,60,1,10,'L'),control('Bed B',0,60,1,10,'L')],
    evaluate:([a,b]) => result([metric('Water remaining',60-a-b,'L',0)],a>=20 && b>=30 && a+b<=60,
      'Both beds receive enough water within the budget.','Meet both bed requirements without exceeding 60 L.'),
  },
  {
    level:2,title:'Choose a drivetrain',target:'studio',
    brief:'A wheel of radius 0.25 m must deliver at least 80 N at the ground. Traction limits force to 110 N. Choose a motor torque that meets the demand without exceeding traction.',
    formula:'Wheel force = torque ÷ radius. Available force is limited by traction.',
    controls:[control('Wheel torque',0,40,1,10,'N·m')],
    evaluate:([torque]) => result([metric('Requested force',torque/0.25,'N'),metric('Available force',Math.min(torque/0.25,110),'N')],
      torque/0.25>=80 && torque/0.25<=110,'The motor meets the demand within the traction limit.',
      'Increase torque to reach 80 N, or reduce it if the requested force exceeds 110 N.'),
  },
  {
    level:3,title:'Tune a sensor threshold',target:'vision',
    brief:'Sample scores for weeds are 96, 87, 78, 69. Crop scores are 82, 64, 44, 25. Choose a threshold that detects at least 75% of weeds with at most one false crop detection.',
    formula:'A score at or above the threshold counts as a detection. Recall = detected weeds ÷ all weeds.',
    controls:[control('Detection threshold',0,100,1,50,'%')],
    evaluate:([threshold]) => {
      const weeds=[96,87,78,69], crops=[82,64,44,25];
      const tp=weeds.filter(s=>s>=threshold).length, fp=crops.filter(s=>s>=threshold).length;
      return result([metric('Weed recall',100*tp/weeds.length,'%',0),metric('Crop false detections',fp,'',0)],
        tp>=3 && fp<=1,'This threshold meets both targets on the sample.',
        'Balance missed weeds against false crop detections. Try a different threshold.');
    },
  },
  {
    level:4,title:'Choose a safe route',target:'navigation',
    brief:'A rover radius is 0.30 m and an obstacle radius is 0.20 m. Keep at least 0.10 m extra clearance. Routes 1, 2 and 3 have lengths of 8, 10 and 13 m and minimum center separations of 0.48, 0.64 and 0.82 m. Choose the shortest safe route.',
    formula:'Required center separation = rover radius + obstacle radius + margin = 0.60 m.',
    controls:[control('Route number',1,3,1,1,'')],
    evaluate:([route]) => {
      const routes=[{length:8,clearance:0.48},{length:10,clearance:0.64},{length:13,clearance:0.82}];
      const r=routes[Math.round(route)-1] ?? routes[0];
      return result([metric('Route length',r.length,'m'),metric('Minimum center separation',r.clearance,'m',2)],route===2,
        'Route 2 is the shortest route with sufficient clearance.','Choose the shortest route with at least 0.60 m separation.');
    },
  },
  {
    level:5,title:'Correct a speed error',target:'control-center',
    brief:'In this simplified proportional controller, the target is 1.0 m/s and measured speed is 0.6 m/s. Choose a gain that produces a correction between 0.3 and 0.5 command units.',
    formula:'Correction = gain × (target speed − measured speed). This is one control step, not a stability test.',
    controls:[control('Proportional gain',0,3,0.1,0.2,'')],
    evaluate:([gain]) => {
      const correction=gain*(1-0.6);
      return result([metric('Speed error',0.4,'m/s'),metric('Correction',correction,'units',2)],
        correction>=0.3-1e-9 && correction<=0.5+1e-9,'The correction falls within the requested range.',
        'Adjust the gain until the correction is between 0.30 and 0.50 units.');
    },
  },
  {
    level:6,title:'Budget battery energy',target:'studio',
    brief:'A rover has 240 Wh available. Driving consumes 90 W for 1.5 hours. Set tool runtime at 60 W while retaining at least 30 Wh reserve and operating the tool for at least 0.75 hours.',
    formula:'Remaining energy = 240 Wh − (90 W × 1.5 h) − (60 W × tool hours).',
    controls:[control('Tool runtime',0,2,0.05,1.8,'h')],
    evaluate:([hours]) => {
      const left=240-90*1.5-60*hours;
      return result([metric('Energy remaining',left,'Wh')],hours>=0.75 && left>=30-1e-9,
        'The tool runs long enough and the battery reserve is intact.','Meet the minimum tool time while retaining 30 Wh.');
    },
  },
  {
    level:7,title:'Compare irrigation costs',target:'game',
    brief:'A plot needs 90 L. A drip system delivers 90% of pumped water to roots and costs 0.04 FC/L. Select the pumped volume to meet demand for at most 4.4 FC.',
    formula:'Root water = pumped volume × 0.9. Cost = pumped volume × 0.04 FC/L.',
    controls:[control('Pumped volume',0,150,1,70,'L')],
    evaluate:([litres]) => result([metric('Root water',litres*0.9,'L'),metric('Cost',litres*0.04,'FC',2)],
      litres*0.9>=90 && litres*0.04<=4.4+1e-9,'The roots receive enough water within budget.',
      'Deliver 90 L to the roots without spending more than 4.4 FC.'),
  },
  {
    level:8,title:'Account for control delay',target:'navigation',
    brief:'A rover travels at 2 m/s. Communication delay adds travel before braking. Braking deceleration is 1 m/s². Keep total stopping distance within 2.5 m.',
    formula:'Stopping distance = speed × delay + speed² ÷ (2 × deceleration). This idealized model excludes additional margins.',
    controls:[control('Communication delay',0,1000,10,800,'ms')],
    evaluate:([ms]) => {
      const d=2*ms/1000+2**2/(2*1);
      return result([metric('Stopping distance',d,'m',2)],d<=2.5+1e-9,
        'The modeled stopping distance meets the target.','Reduce the delay until the modeled distance is at most 2.5 m.');
    },
  },
  {
    level:9,title:'Evaluate a model on held-out data',target:'models',
    brief:'Held-out weed scores are 98, 91, 85, 77, 62. Crop scores are 72, 55, 38, 21. Adjust the threshold to achieve at least 80% precision and 80% recall on this sample. This small sample cannot establish field safety.',
    formula:'Precision = true positives ÷ all detections. Recall = true positives ÷ all weeds.',
    controls:[control('Detection threshold',0,100,1,50,'%')],
    evaluate:([threshold]) => {
      const tp=[98,91,85,77,62].filter(s=>s>=threshold).length;
      const fp=[72,55,38,21].filter(s=>s>=threshold).length;
      const precision=tp+fp ? tp/(tp+fp) : 0, recall=tp/5;
      return result([metric('Precision',100*precision,'%',0),metric('Recall',100*recall,'%',0)],
        precision>=0.8 && recall>=0.8,'Both metrics meet the sample targets.','Find a threshold that meets both precision and recall targets.');
    },
  },
  {
    level:10,title:'Plan an industrial expansion',target:'game',
    brief:'An expansion sells 40 crates at 18 FC each. Fixed monthly costs are 320 FC and variable costs are 6 FC per crate. Sales tax is 5% of revenue. Find the minimum number of crates that yields at least 100 FC operating surplus.',
    formula:'Surplus = crates × price × (1 − tax) − fixed costs − crates × variable cost.',
    controls:[control('Crates sold',0,40,1,20,'crates')],
    evaluate:([crates]) => {
      const surplus=crates*18*0.95-320-crates*6;
      const previous=(crates-1)*18*0.95-320-(crates-1)*6;
      return result([metric('Operating surplus',surplus,'FC',2)],surplus>=100 && previous<100,
        'This is the minimum sales volume that reaches the target.','Find the smallest whole number of crates that yields at least 100 FC.');
    },
  },
];

export function normalizeWorkshopProgress(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const completed: number[] = [];
  for (let level=1;level<=CAREER_WORKSHOPS.length;level++) {
    if (!raw.includes(level)) break;
    completed.push(level);
  }
  return completed;
}
export function canOpenWorkshop(level: number, careerLevel: number, completed: readonly number[]): boolean {
  return Number.isInteger(level) && level>=1 && level<=CAREER_WORKSHOPS.length && level<=careerLevel &&
    Array.from({length:level-1},(_,i)=>i+1).every(n=>completed.includes(n));
}
