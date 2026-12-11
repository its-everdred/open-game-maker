import type { GameFrameController } from '../../features/editor/frame';
import type { PlayerSaves } from './player-saves';

/** Hold explicit navigation until a native snapshot has reached the local outbox. */
export async function persistBeforeLeave(frame: GameFrameController, saves: PlayerSaves): Promise<void> {
  if (!frame.captureSave) throw new Error('save capture unavailable');
  frame.pause();
  await saves.checkpoint(await frame.captureSave());
}
