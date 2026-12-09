import './style.css';
import { FadedGardenScene, type ProjectedSanctuaryMarker } from './scene/FadedGardenScene';
import { GARDEN_PHASES, PHASE_ORDER, type GardenPhaseId } from './scene/themes';
import { SANCTUARY_NODES, type SanctuaryId } from './scene/sanctuaries';
import { ConservatorySoundscape } from './audio/soundscape';

const stage = document.getElementById('canvas-stage');
if (!stage) {
  throw new Error('Missing #canvas-stage mount element');
}

const phaseButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-phase]'));
const trailButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-sanctuary]'));
const beaconButtons = new Map<SanctuaryId, HTMLButtonElement>();
document.querySelectorAll<HTMLButtonElement>('[data-beacon]').forEach((btn) => {
  const id = btn.dataset.beacon as SanctuaryId | undefined;
  if (id) beaconButtons.set(id, btn);
});

const titleEl = document.getElementById('garden-title');
const whisperEl = document.getElementById('garden-whisper');
const phaseNoteEl = document.getElementById('phase-note');
const soundBtn = document.getElementById('btn-sound');
const motionBtn = document.getElementById('btn-motion');
const motionLabelEl = document.getElementById('motion-label');
const zenBtn = document.getElementById('btn-zen');
const zenRestoreBtn = document.getElementById('btn-zen-restore');
const cursorHalo = document.getElementById('cursor-halo');

const soundscape = new ConservatorySoundscape();
let activePhaseId: GardenPhaseId = 'fading';
let activeSanctuaryId: SanctuaryId = 'heart';

function setNoteText(text: string): void {
  if (!phaseNoteEl || phaseNoteEl.textContent === text) return;
  phaseNoteEl.classList.add('is-shifting');
  window.setTimeout(() => {
    phaseNoteEl.textContent = text;
    phaseNoteEl.classList.remove('is-shifting');
  }, 240);
}

function setHeroTitle(text: string): void {
  if (!titleEl || titleEl.textContent === text) return;
  titleEl.classList.add('is-shifting');
  window.setTimeout(() => {
    titleEl.textContent = text;
    titleEl.classList.remove('is-shifting');
  }, 260);
}

function applyPhaseUI(phaseId: GardenPhaseId): void {
  activePhaseId = phaseId;
  const phase = GARDEN_PHASES[phaseId];
  document.documentElement.dataset.theme = phase.uiMode;

  phaseButtons.forEach((btn) => {
    const active = btn.dataset.phase === phaseId;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  if (activeSanctuaryId === 'heart') {
    setNoteText(phase.poeticNote);
  }
}

function applySanctuaryUI(id: SanctuaryId, justAwakenedAll: boolean): void {
  activeSanctuaryId = id;
  const node = SANCTUARY_NODES[id];

  trailButtons.forEach((btn) => {
    const match = btn.dataset.sanctuary === id;
    btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    if (match) btn.dataset.discovered = 'true';
  });

  if (id === 'heart') {
    setHeroTitle('fadedgarden');
    setNoteText(
      justAwakenedAll
        ? 'All four quiet places remember their color'
        : GARDEN_PHASES[activePhaseId].poeticNote,
    );
    if (whisperEl) {
      whisperEl.textContent =
        'Sweep light to restore lost color. Hold to remember the bloom before it fades again.';
    }
  } else {
    setHeroTitle(node.label.toLowerCase());
    setNoteText(justAwakenedAll ? 'Lost pigment briefly returns across the glasshouse' : node.whisper);
    if (whisperEl) {
      whisperEl.textContent = `${node.hint}. Drag to orbit or return to The Bloom.`;
    }
  }
}

function updateSpatialBeacons(markers: ProjectedSanctuaryMarker[]): void {
  for (const m of markers) {
    const btn = beaconButtons.get(m.id);
    if (!btn) continue;
    btn.classList.toggle('is-visible', m.visible);
    btn.dataset.discovered = m.discovered ? 'true' : 'false';
    if (m.visible) {
      btn.style.transform = `translate3d(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px, 0)`;
    }
  }
}

const garden = new FadedGardenScene(stage, {
  onPhaseChange: (phaseId) => {
    applyPhaseUI(phaseId);
    soundscape.setPhase(phaseId);
  },
  onSanctuaryChange: (id, _discoveredCount, justAwakenedAll) => {
    document.body.classList.add('has-interacted');
    applySanctuaryUI(id, justAwakenedAll);
    soundscape.playResonanceChord(justAwakenedAll);
  },
  onMarkersUpdate: updateSpatialBeacons,
  onRipple: (strength) => {
    document.body.classList.add('has-interacted');
    soundscape.playWaterChime(strength);
  },
  onHoldStateChange: (holding) => {
    document.body.classList.add('has-interacted');
    cursorHalo?.classList.toggle('is-holding', holding);
    soundscape.setHoldBloom(holding);
  },
});

// Phase controls
phaseButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.phase as GardenPhaseId | undefined;
    if (!id) return;
    document.body.classList.add('has-interacted');
    garden.setPhase(id);
  });
});

// Sanctuary trail & 3D spatial beacon click navigation
trailButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.sanctuary as SanctuaryId | undefined;
    if (!id) return;
    garden.focusSanctuary(id);
  });
});

beaconButtons.forEach((btn, id) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    garden.focusSanctuary(id);
  });
});

// Soundscape toggle
soundBtn?.addEventListener('click', () => {
  const active = soundscape.toggle();
  soundBtn.dataset.active = active ? 'true' : 'false';
  soundBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
});

// Motion pause / resume (WCAG 2.2.2)
motionBtn?.addEventListener('click', () => {
  const paused = garden.togglePause();
  if (motionLabelEl) {
    motionLabelEl.textContent = paused ? 'Resume' : 'Stillness';
  }
  motionBtn.setAttribute('aria-label', paused ? 'Resume garden motion' : 'Pause garden motion');
});

// Zen pure canvas mode
function setZenMode(enabled: boolean): void {
  document.body.classList.toggle('zen-mode', enabled);
}

zenBtn?.addEventListener('click', () => setZenMode(true));
zenRestoreBtn?.addEventListener('click', () => setZenMode(false));

// Keyboard exploration: 1-4 hours, ArrowLeft/Right wander sanctuaries, 0 returns home, Space ripples, H Zen
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key >= '1' && e.key <= '4') {
    const next = PHASE_ORDER[Number(e.key) - 1];
    if (next) garden.setPhase(next);
  } else if (e.key === 'ArrowRight') {
    garden.cycleSanctuary(1);
  } else if (e.key === 'ArrowLeft') {
    garden.cycleSanctuary(-1);
  } else if (e.key === '0') {
    garden.focusSanctuary('heart');
  } else if (e.key === 'h' || e.key === 'H') {
    setZenMode(!document.body.classList.contains('zen-mode'));
  } else if (e.key === 'Escape') {
    if (document.body.classList.contains('zen-mode')) {
      setZenMode(false);
    } else if (garden.getActiveSanctuary() !== 'heart') {
      garden.focusSanctuary('heart');
    }
  } else if (e.key === ' ') {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag !== 'BUTTON' && tag !== 'A') {
      e.preventDefault();
      garden.triggerRippleAtCenter();
    }
  }
});

// Silky damped custom halo reticle
if (
  cursorHalo &&
  window.matchMedia('(pointer: fine)').matches &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches
) {
  let targetX = -100;
  let targetY = -100;
  let curX = -100;
  let curY = -100;
  let visible = false;

  window.addEventListener('pointermove', (e) => {
    targetX = e.clientX;
    targetY = e.clientY;
    if (!visible) {
      curX = targetX;
      curY = targetY;
      visible = true;
      cursorHalo.classList.add('is-visible');
    }
  });

  document.addEventListener('pointerleave', () => {
    visible = false;
    cursorHalo.classList.remove('is-visible');
  });

  const tickCursor = (): void => {
    curX += (targetX - curX) * 0.16;
    curY += (targetY - curY) * 0.16;
    cursorHalo.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
    window.requestAnimationFrame(tickCursor);
  };
  window.requestAnimationFrame(tickCursor);
}

if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  garden.togglePause();
  if (motionLabelEl) motionLabelEl.textContent = 'Resume';
}

applyPhaseUI('fading');

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    garden.dispose();
    soundscape.dispose();
  });
}
