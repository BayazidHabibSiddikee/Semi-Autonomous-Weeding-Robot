# Verified Field controls

Open Field control settings before starting a session. Assign a physical letter, number, arrow or Space to each action. Conflicting assignments are rejected. Arrow keys and Space remain available as fixed alternatives. Escape cancels key capture, and Reset controls restores defaults. Settings are saved in the current browser when local storage is available.

Standard gamepads use the left stick or D-pad for movement. Select the tool button and adjust the stick deadzone to reduce drift. The field uses digital commands after the deadzone. Release the controller to neutral after reconnecting or returning to the window. Unsupported controller mappings require keyboard or touch controls.

Touch buttons operate while held and release on pointer cancellation. The field pauses while the window is unfocused or hidden, while an editable control has focus, or while a modal is open. Release controls before returning. Hardware inertia can still affect movement after commands are released.

The directional pad supports simultaneous movement and tool input. Choose the tool side in Field control settings. Open Field practice lessons in Field Lab or Verified Field to try the same simulation locally without spending supplies or earning cloud credit. Closing practice stops the simulation. Focus a touch button and hold Space or Enter to operate it with a keyboard.

Run `npm run test:field-practice-browser` to check simulated multitouch, cancellation and keyboard movement in Chromium. This does not replace testing on physical phones and controllers.

End without credit cancels the cloud session. If the network fails, retry ending the session. If verification already succeeded, use Verify to recover the result. Starting a new session after cancellation creates a new session. Cancellation grants no rewards.

Run `npm run test:field-controls-browser` for keyboard capture, conflict rejection and reset in Chromium. Run `npm run test:field-emulator` for ownership and cancellation checks. Test physical controllers, touch devices and keyboard layouts in staging before release.

## Steering and tool feedback

Slide a thumb around the drive pad to combine steering with forward or reverse motion. Slide to the center or outside the pad to coast. The other thumb can hold the tool independently. These inputs use the same commands as the controller and keyboard. Program mode still accepts only its enable control.

The top-down map shows the tool range and nearest target. The progress meter reflects the field simulation. In harvest mode partial treatment stays with the weed. A patrol response requires a continuous one-second hold in range. Letting go resets the patrol timer. The indicators do not steer or trigger a tool.
