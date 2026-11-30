import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameModal } from './components/GameModal';
import { TitleOverlay } from './components/TitleOverlay';
import { SnowPlowEngine } from './game/engine';
import { SHIFTS } from './game/levels';
import type { GamePhase, HudSnapshot, UpgradeKey } from './types/game';

const INITIAL_HUD: HudSnapshot = {
  shiftIndex: 0,
  shiftName: SHIFTS[0].name,
  shiftCount: SHIFTS.length,
  clearPercent: 0,
  targetPercent: SHIFTS[0].targetPercent,
  drivewaysCleared: 0,
  drivewaysTotal: SHIFTS[0].driveways.length,
  coins: 0,
  score: 0,
  combo: 1,
  maxComboReached: 1,
  comboTimerRatio: 0,
  boostCharge: 1,
  isBoosting: false,
  speedKmh: 0,
  upgrades: { blade: 1, engine: 1, combo: 1, boost: 1 },
  muted: false,
  recentEvent: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnowPlowEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const phaseRef = useRef<GamePhase>('title');

  const updatePhase = useCallback((next: GamePhase) => {
    phaseRef.current = next;
    setPhase(next);
    engineRef.current?.setPhase(next);
  }, []);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new SnowPlowEngine(mountEl, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onShiftComplete: (snapshot) => {
        setHud(snapshot);
        const isLast = snapshot.shiftIndex >= SHIFTS.length - 1;
        const nextPhase: GamePhase = isLast ? 'victory' : 'shift_complete';
        phaseRef.current = nextPhase;
        setPhase(nextPhase);
        engine.setPhase(nextPhase);
      },
      onPauseToggle: () => {
        const cur = phaseRef.current;
        if (cur === 'playing') {
          phaseRef.current = 'paused';
          setPhase('paused');
          engine.setPhase('paused');
        } else if (cur === 'paused') {
          phaseRef.current = 'playing';
          setPhase('playing');
          engine.setPhase('playing');
        }
      },
      onUpgradeShortcut: () => {
        setDockOpen((prev) => !prev);
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.startNewGame();
    phaseRef.current = 'playing';
    setPhase('playing');
  }, []);

  // Enter / Space starts game from Title screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStart]);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handlePurchaseUpgrade = useCallback((key: UpgradeKey) => {
    engineRef.current?.purchaseUpgrade(key);
  }, []);

  const handleNextShift = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.startNextShift();
    phaseRef.current = 'playing';
    setPhase('playing');
  }, []);

  const handleReplayShift = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.replayShift();
    phaseRef.current = 'playing';
    setPhase('playing');
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0f1a28]">
      {/* Isolated Three.js WebGL Mount */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 z-0"
        aria-label="Frostline 3D snow-plowing viewport"
      />

      {phase === 'title' && (
        <TitleOverlay
          muted={hud.muted}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      )}

      {phase !== 'title' && (
        <GameHud
          hud={hud}
          dockOpen={dockOpen}
          onToggleDock={() => setDockOpen((v) => !v)}
          onPurchaseUpgrade={handlePurchaseUpgrade}
          onToggleMute={handleToggleMute}
          onPause={() => updatePhase('paused')}
        />
      )}

      <GameModal
        phase={phase}
        hud={hud}
        onResume={() => updatePhase('playing')}
        onNextShift={handleNextShift}
        onReplayShift={handleReplayShift}
        onRestartAll={handleStart}
      />
    </main>
  );
}
