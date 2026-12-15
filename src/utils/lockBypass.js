import {AppState} from 'react-native';

// Opening a system picker, permission dialog, the camera or the mail app moves the
// app to the background. That's the user's own action, not them leaving, so the
// privacy lock must not engage. Wrap such calls in runExternal().
const SAFETY_TIMEOUT_MS = 2 * 60 * 1000; // never bypass longer than this
const SETTLE_DELAY_MS = 1500; // lets a late 'background' event arrive after the call resolves

let active = 0;
let clearTimer = null;
let safetyTimer = null;

const clearAll = () => {
  active = 0;
  clearTimeout(clearTimer);
  clearTimeout(safetyTimer);
  clearTimer = null;
  safetyTimer = null;
};

export const lockBypass = {
  isActive: () => active > 0,

  // Called by the lock when the app returns to the foreground.
  onForeground() {
    if (active > 0) {
      clearTimeout(clearTimer);
      clearTimer = setTimeout(clearAll, SETTLE_DELAY_MS);
    }
  },
};

export const runExternal = async fn => {
  active += 1;
  clearTimeout(clearTimer);
  clearTimeout(safetyTimer);
  safetyTimer = setTimeout(clearAll, SAFETY_TIMEOUT_MS);
  try {
    return await fn();
  } finally {
    // If the app is already in the foreground, clear shortly after; otherwise
    // onForeground() clears it when the user comes back.
    if (AppState.currentState === 'active') {
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => {
        active = Math.max(0, active - 1);
        if (active === 0) clearAll();
      }, SETTLE_DELAY_MS);
    } else {
      // keep the bypass active; onForeground() clears it after the user returns
    }
  }
};
