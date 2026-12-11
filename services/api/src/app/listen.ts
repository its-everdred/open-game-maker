import type { Server } from 'node:http';

/** First descriptor systemd passes to a socket-activated service (sd_listen_fds). */
const SD_LISTEN_FDS_START = 3;

/**
 * Listens on the socket systemd passed under `name` (ops/systemd/ogm-api*.socket, #2377), else binds `host:port`.
 * systemd keeps the listening socket open across a restart, so requests queue in the kernel instead of being refused.
 */
export function listenOn(
  server: Pick<Server, 'listen'>,
  name: string,
  port: number,
  host: string,
  // systemd sets LISTEN_* per process (sd_listen_fds); they are not OGM configuration.
  // eslint-disable-next-line no-restricted-properties
  env: NodeJS.ProcessEnv = process.env,
  pid: number = process.pid,
): 'systemd' | 'bound' {
  const count = Number(env.LISTEN_FDS);
  const index = (env.LISTEN_FDNAMES ?? '').split(':').indexOf(name);
  if (Number(env.LISTEN_PID) === pid && Number.isInteger(count) && index >= 0 && index < count) {
    server.listen({ fd: SD_LISTEN_FDS_START + index });
    return 'systemd';
  }
  server.listen(port, host);
  return 'bound';
}
