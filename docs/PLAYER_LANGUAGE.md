# Player language

The header offers English and বাংলা. The choice is stored in the browser when storage is available. The document language changes with the selection.

The navigation, getting-started guide, crop planner, career level summaries, objective labels, rewarded hint text, knowledge checks and core crop-sale buttons support both languages. Question and answer IDs are unchanged when switching languages.

Other engineering tools, some market details, server error messages and legal notices remain in English. Review translations with native-speaking players before a public launch. Language selection does not change the farm country or economy.

## Verification

Run `npm test` for translation coverage and price calculation checks. Run `npm run test:crop-planner-browser` for language switching, storage and the crop and learning flows in Chromium. Run `npm run test:field-emulator` to verify cloud sales.

Cloud crop prices use the same calculation in the market display and the server transaction. Regional suitability adjustments shown in local practice do not apply to cloud sales.
