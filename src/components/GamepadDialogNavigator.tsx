import { useEffect } from 'react';

const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

function getFocusable(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter((element) => element.getClientRects().length > 0 && !element.hasAttribute('hidden'));
}

function focusWithGamepad(element: HTMLElement) {
  document.querySelectorAll('.gamepad-nav-focus').forEach((current) => current.classList.remove('gamepad-nav-focus'));
  element.classList.add('gamepad-nav-focus');
  element.focus();
}

/** Give open modal dialogs standard gamepad focus, confirm, cancel, and keyboard tab trapping. */
export function GamepadDialogNavigator() {
  useEffect(() => {
    let activeDialog: HTMLElement | null = null;
    let focusBeforeDialog: HTMLElement | null = null;
    let previousButtons: boolean[] = [];
    let previousDirection = '';
    let lastMoveAt = 0;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const dialog = document.querySelector<HTMLElement>('[aria-modal="true"]');
      if (!dialog) return;
      const focusable = getFocusable(dialog);
      if (!focusable.length) return;
      const current = focusable.indexOf(document.activeElement as HTMLElement);
      const nextIndex = event.shiftKey
        ? current <= 0 ? focusable.length - 1 : current - 1
        : current < 0 || current === focusable.length - 1 ? 0 : current + 1;
      event.preventDefault();
      document.querySelectorAll('.gamepad-nav-focus').forEach((element) => element.classList.remove('gamepad-nav-focus'));
      focusable[nextIndex].focus();
    };
    window.addEventListener('keydown', onKeyDown, true);
    const onPointerDown = () => document.querySelectorAll('.gamepad-nav-focus').forEach((element) => element.classList.remove('gamepad-nav-focus'));
    window.addEventListener('pointerdown', onPointerDown, true);

    const interval = window.setInterval(() => {
      let pads: (Gamepad | null)[] = [];
      try { if (typeof navigator.getGamepads === 'function') pads = Array.from(navigator.getGamepads()); } catch { /* Gamepad access may await a user gesture. */ }
      const pad = pads.find((item): item is Gamepad => Boolean(item?.connected && item.mapping === 'standard'));
      const pressed = pad?.buttons.map((button) => button.pressed) ?? [];
      const justPressed = (index: number) => Boolean(pressed[index] && !previousButtons[index]);
      previousButtons = pressed;

      const dialog = document.querySelector<HTMLElement>('[aria-modal="true"]');
      if (!dialog) {
        document.querySelectorAll('.gamepad-nav-focus').forEach((element) => element.classList.remove('gamepad-nav-focus'));
        if (activeDialog && focusBeforeDialog?.isConnected) focusBeforeDialog.focus();
        activeDialog = null;
        focusBeforeDialog = null;
        previousDirection = '';
        lastMoveAt = 0;
        return;
      }
      const focusable = getFocusable(dialog);
      if (!focusable.length) return;
      if (dialog !== activeDialog) {
        activeDialog = dialog;
        focusBeforeDialog = document.activeElement instanceof HTMLElement && !dialog.contains(document.activeElement)
          ? document.activeElement
          : null;
        if (!dialog.contains(document.activeElement)) {
          const initial = dialog.querySelector<HTMLElement>('[data-gamepad-initial-focus]')
            ?? focusable.find((element) => element instanceof HTMLButtonElement)
            ?? focusable[0];
          focusWithGamepad(initial);
        }
      }
      if (!pad) return;

      const x = pad.axes[0] ?? 0;
      const y = pad.axes[1] ?? 0;
      const direction = pad.buttons[12]?.pressed || y < -0.55 ? 'up'
        : pad.buttons[13]?.pressed || y > 0.55 ? 'down'
        : pad.buttons[14]?.pressed || x < -0.55 ? 'left'
        : pad.buttons[15]?.pressed || x > 0.55 ? 'right' : '';
      const now = performance.now();
      if (direction && (direction !== previousDirection || now - lastMoveAt >= 380)) {
        const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
        const step = direction === 'up' || direction === 'left' ? -1 : 1;
        const nextIndex = currentIndex < 0
          ? (step > 0 ? 0 : focusable.length - 1)
          : (currentIndex + step + focusable.length) % focusable.length;
        focusWithGamepad(focusable[nextIndex]);
        lastMoveAt = now;
      } else if (!direction) {
        lastMoveAt = 0;
      }
      previousDirection = direction;

      if (justPressed(0)) (document.activeElement as HTMLElement | null)?.click();
      if (justPressed(1)) {
        const close = dialog.querySelector<HTMLElement>('[data-gamepad-cancel], [aria-label*="close" i], button[title*="close" i]');
        if (close) close.click();
        else dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      }
    }, 90);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, []);

  return null;
}
