import { QuantumHeistGame } from './game';
import { notifyFirstFrameReady } from './ytPlayables';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }
  // Notify Playables as soon as the loading splash frame paints
  requestAnimationFrame(() => notifyFirstFrameReady());
  const game = new QuantumHeistGame(canvas);
  await game.init();
}

void bootstrap();
