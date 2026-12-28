# Crop care and harvests

The crop planner connects farm supplies to field work. In local Farm World, open the planner above the game. In a connected career, open Verified Field and select an unlocked plot. Both planners support plots unlocked by career progression. In local Farm World, selecting a plot loads its crop into the field exercise. Each plot keeps its own crop batch. Verified Field uses the selected plot’s simulation parameters.

## Play cycle

1. Choose an unlocked crop and plant it. Planting consumes one seed.
2. Water the crop to advance a simulated growing day. The target depends on the crop and the country selected when planting.
3. Once growth is complete, finish the field harvest. The harvest adds one crate to market storage.
4. Sell the crate at the market and use the proceeds for supplies and equipment.

Water above the daily target is consumed without increasing growth. Smaller amounts advance growth partially. Clearing a crop discards the seed and water already used. An empty farm short of starter supplies can request nursery recovery. Recovery restores enough supplies for one tomato crop without awarding coins.

## Model limitations

Growth advances when the player chooses to water. These are compressed simulation steps and do not represent real calendar days. The quantities and country multipliers are educational tuning values. They are not agronomic recommendations or calibrated field measurements. Crop batches retain their planting country if the career region changes.

## Cloud integrity

Cloud commands validate plot and crop unlocks and available supplies within the career transaction. Planting uses the action ID as the batch identity. A verified harvest session records the batch identity, and completion checks and removes that exact mature batch in the reward transaction. Clearing and replanting invalidates the old session. Patrol missions do not consume crops.

Existing profiles without crop batches start with empty plots. Deploy the web build and Functions together. Start a fresh harvest session after upgrading. Local saves are practice data and cannot be used to credit a cloud career.

## Verification

- `npm test` covers growth, resource consumption, unlocks and recovery.
- `npm run test:crop-planner-browser` exercises the local planner in Chromium.
- `npm run test:field-emulator` checks cloud harvest verification, including stale batches.
- `npm run test:career-journey` exercises all ten career levels with simulated time and emulator quota windows.
