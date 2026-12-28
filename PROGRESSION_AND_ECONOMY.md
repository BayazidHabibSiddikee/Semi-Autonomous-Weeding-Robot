# Progression and Farm Economy

AgriFarma uses ten sequential career levels grouped into five farm-size stages. Players must satisfy the current level's objectives and explicitly advance before the next level becomes active. The career ladder covers first crops, sales and reserves, land expansion, bought equipment, Robot Studio connections, sensing, autonomy, and industrial-scale operation.

## Career loop

1. Work a field: clear weeds and harvest crops.
2. Harvested produce is added to inventory by crop type.
3. Sell only crates that are actually in inventory. Sales update the wallet, lifetime earnings, monthly sales, and sales objectives.
4. Buy parts and supplies with Farm Coins. Parts have a minimum farm-stage requirement.
5. Meet the next level's farm size, work, sales, cash reserve, equipment, programming and knowledge-check goals.
6. Advance one career level, then purchase the next land expansion when its stage requirements and cost are met.
7. Close the farm month to pay recurring bills. Unpaid balances carry as arrears.

## Farm Coins and monthly costs

Country profiles currently provide game-only multipliers and monthly estimates for labor, water, energy, land lease, property tax, sales tax, and equipment maintenance. They are denominated in Farm Coins and intentionally do not represent real tax law or local accounting. Verified Field also uses illustrative plot and country soil coefficients for traction and rolling resistance. Real regional measurements and tax data would require validation before making real-world predictions.

Crop prices vary by crop and selected game economy profile. Monthly sales are used to estimate the sales-tax line at month close. The market shows a cost breakdown before settlement. If the wallet cannot cover the bill, the available balance is collected and the remainder becomes expense arrears.

## Save behavior

Existing saves are normalized when loaded. Legacy aggregate produce crates migrate to tomato inventory, and older farm-stage saves are assigned a career level that keeps their unlocked stage usable. Cloud synchronization includes career, inventory, economy, and progression fields. Local saves are for offline play. The optional server economy validates transactions and replays verified missions before awarding cloud credit.

## Current scope

The ten-level ladder, stage and part gates, crop inventory and sale checks, country profiles, monthly expense settlement, and UI are implemented in this project. Verified Field supports eight stage-gated crops across 12 stage-gated plots. Server-issued sessions bind the crop, plot and country, replay the work, and credit the resulting inventory. Other Farm World modes remain local practice. Seasonal crop yields and real country-specific economic datasets remain unvalidated.

See [Career knowledge checks](docs/CAREER_KNOWLEDGE_CHECKS.md) for the learning topics and rollout.

## Farm budget learning planner

The market budget panel estimates how many crates of a selected crop would cover the current bill. It includes the additional sales tax on those crates and compares the estimate with current stock. It also shows the fixed monthly cost increase for the next farm stage. The estimate makes no purchase or sale and assumes the current price and farm size remain unchanged.

The client and callable Functions use the same `functions/farmBudget.mjs` calculation and fictional country rates. Tests cover all country profiles, farm sizes and minimum-sale rounding. The rates are game settings and should not be used for real farm accounting.

Run `npm run test:farm-budget-browser` for the market panel browser check.
