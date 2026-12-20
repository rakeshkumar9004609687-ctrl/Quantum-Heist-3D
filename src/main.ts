import { QuantumHeistGame } from './game';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Missing #game-canvas element');
  }
  const game = new QuantumHeistGame(canvas);
  await game.init();
}

void bootstrap();
