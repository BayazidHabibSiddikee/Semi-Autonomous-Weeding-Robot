# Learning paths

The Learn screen offers three career-gated playlists, a searchable resource library and ten lessons. Playlist steps unlock in order. Lessons include two scenario questions with feedback, retries and links to the corresponding lab. A learner must pass each check to record mastery. Reading a lesson remains available for review.

Knowledge-check progress and reading marks are stored on the current device. Existing reading marks do not automatically grant mastery. Local mastery does not authorize Farm Coins or cloud career advancement. The game career and its server-verified rewards remain separate.

The resource catalog in `src/game/learningResources.ts` records the publisher, format, topic, related lesson and review date. Links lead to external publishers, whose availability and terms may change. The catalog does not host their videos or course materials. Model training exercises must run on Kaggle or Google Colab under the project instructions. Model Lab supports inference and evaluation of user-selected models.

Run `npm run test:learning-browser` with Chromium installed for the prerequisite and quiz interaction smoke test. Unit tests cover prerequisite reachability, invalid saved progress, resource references and combined filters. Review external resources periodically and update the review dates after checking their content.

## Career workshops

The career bar opens ten applied workshops, one per career level. Each exercise has adjustable inputs, calculated outputs, a test button and a link to a related lab. The next workshop requires both the matching career level and completion of the previous workshop. Progress is stored on the device and never grants coins or advances the server career. The examples use simplified models and small fixed datasets, so their results do not establish real-world safety or model performance.

Run `npm test -- --run tests/careerWorkshops.test.ts` to check reachability and boundaries. Run `npm run test:workshops-browser` with Chromium to check controls, feedback, progression and local persistence.

## Field practical lessons

Field Lab includes five sequential local practice exercises covering driving, selective treatment, harvest assessment, patrol response and battery management. The simulator measures motion, weed and crop outcomes, target response, battery and collisions. Completion unlocks the next exercise on the current device. These practice records do not grant coins or advance the cloud career. Patrol targets appear as pink markers and turn green after a response.

Run `npm run test:field-practice-browser` with Chromium installed to check touch and keyboard input, completion and persistence. The unit tests also drive simulated routes to verify that the treatment, harvest and patrol objectives are reachable. These exercises use the game’s simplified field model and do not certify real robot operation.
