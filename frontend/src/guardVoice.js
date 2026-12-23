// Speaks Security Guard AI lines using the browser's built-in
// speechSynthesis API (no external TTS/API key -- keeps this within the
// "no Generative AI" constraint). Falls back to subtitle-only if
// speechSynthesis is unavailable.

import { API_BASE } from "./config.js";
import { ICON_VOL_ON, ICON_VOL_OFF } from "./icons.js";

let voiceEnabled = true;
let subtitleTimer = null;

export function initGuardVoice() {
  const globalBtn = document.getElementById("voice-toggle-btn");
  const pauseBtn = document.getElementById("pause-voice-toggle-btn");
  
  const toggle = () => setVoiceEnabled(!voiceEnabled);
  
  if (globalBtn) globalBtn.addEventListener("click", toggle);
  if (pauseBtn) pauseBtn.addEventListener("click", toggle);
}

export function setVoiceEnabled(enabled) {
  voiceEnabled = enabled;
  const globalBtn = document.getElementById("voice-toggle-btn");
  const pauseBtn = document.getElementById("pause-voice-toggle-btn");
  
  if (globalBtn) {
    globalBtn.innerHTML = voiceEnabled ? `${ICON_VOL_ON} <span>VOICE</span>` : `${ICON_VOL_OFF} <span>MUTED</span>`;
    globalBtn.classList.toggle("muted", !voiceEnabled);
  }
  if (pauseBtn) {
    pauseBtn.innerHTML = voiceEnabled ? `${ICON_VOL_ON} <span>ON</span>` : `${ICON_VOL_OFF} <span>OFF</span>`;
  }
}

export function onPuzzlePassed(stars = 3) {
  if (stars >= 3) {
    guardSpeak("attempt_passed_3star");
  } else if (stars === 2) {
    guardSpeak("attempt_passed_2star");
  } else {
    guardSpeak("attempt_passed_1star");
  }
}

export function onPuzzleFailed() {
  guardSpeak("attempt_failed");
}

export async function guardSpeak(event) {
  let line;
  try {
    const res = await fetch(`${API_BASE}/api/guard/line/${event}`);
    const data = await res.json();
    line = data.line;
  } catch (err) {
    console.warn("[BlackVault] guard line fetch failed", err);
    return;
  }

  const subtitle = document.getElementById("guard-subtitle");
  if (subtitle) {
    if (subtitleTimer) clearTimeout(subtitleTimer);
    subtitle.textContent = line;
    subtitle.classList.add("visible");
    subtitleTimer = setTimeout(() => {
      subtitle.classList.remove("visible");
      subtitleTimer = null;
    }, 4500);
  }

  if (voiceEnabled && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(line);
      utter.pitch = 0.7;
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      // Audio speech error fallback ignored
    }
  }
}
