import { playedTrailer } from './trailerVideo';

// The real cover goes back to its tile as soon as another game is picked. The outgoing panel keeps this still of it,
// so the art on screen never empties while the panel fades.
export function holdCoverStill(layer: HTMLElement, host: HTMLElement, trailerUrl?: string | null): void {
  const still = host.cloneNode(true) as HTMLElement;
  still.dataset.coverStill = '';
  /* A lazy copy can paint a frame late, which would be the blank this exists to prevent. */
  still.querySelectorAll('img').forEach((image) => image.setAttribute('loading', 'eager'));
  const canvases = host.querySelectorAll('canvas');
  still
    .querySelectorAll('canvas')
    .forEach((canvas, index) => canvas.getContext('2d')?.drawImage(canvases[index]!, 0, 0));
  const video = trailerUrl ? playedTrailer(trailerUrl) : undefined;
  if (video) {
    const frame = document.createElement('canvas');
    /* is-held lays the frame over the cover, where the trailer was. */
    frame.className = 'game-cover-image is-held';
    frame.width = video.videoWidth;
    frame.height = video.videoHeight;
    frame.getContext('2d')?.drawImage(video, 0, 0);
    still.append(frame);
  }
  layer.querySelector('[data-cover-slot]')?.append(still);
}
