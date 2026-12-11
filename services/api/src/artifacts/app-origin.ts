import type { AppDeps } from '../app/types.js';

/** The same origins trusted by app authentication may initiate an app-origin asset request. */
export function allowedAppOrigin(deps: AppDeps, origin: string | undefined): boolean {
  return !origin || origin === deps.config.appOrigin || (deps.config.previewOrigins ?? []).includes(origin);
}
