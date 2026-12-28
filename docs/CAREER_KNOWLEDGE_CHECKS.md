# Career knowledge checks

Each transition to Career Levels 2–10 includes one short question alongside the existing field, economy and engineering objectives. Open Market & Contracts → career stages to answer. Players can retry without ads or a coin cost. A correct answer reveals an explanation and is saved before advancement.

| Level | Topic |
| --- | --- |
| 2 | Crop watering |
| 3 | Farm expenses and arrears |
| 4 | Soil moisture |
| 5 | Slope torque |
| 6 | Sensor calibration |
| 7 | Feedback control |
| 8 | ML evaluation |
| 9 | Communication loss |
| 10 | Equipment economics |

Questions and explanations live in `functions/careerChecks.json`. They are also included in the web bundle. These checks teach concepts and provide practice. They do not certify competency or prevent a player from inspecting the answer key.

## Saving and rollout

Local careers save completed checks with the career. Cloud careers submit answers to the economy function, which accepts only the next level's correct answer and records completion in the transaction ledger. Advancing requires the saved check as well as all existing objectives. A repeated action ID is idempotent. Existing careers retain their current level and must complete the check for their next transition. Deploy the web client and Functions together.

## Verification

Run `npm test` for catalog and local progression checks. The Chromium crop-planner test also exercises incorrect and correct quiz answers. Run `npm run test:career-journey` for all nine cloud transitions, including rejection of skipped and incorrect answers. These tests use the local emulator.
