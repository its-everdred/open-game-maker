import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** sd_listen_fds(3): the first passed descriptor is always 3. */
const FIRST_FD = 3;

/**
 * Listening sockets systemd passed to this process (`ops/systemd/ogm-api.socket`, #2377), in the unit's
 * `ListenStream=` order: the private port, then the public one. Empty when the API was not socket-activated (dev,
 * tests, `ogm-prod-start`). Clears the `LISTEN_*` variables so the processes the API spawns never claim them.
 */
export function inheritedSockets(
  // systemd's socket-passing protocol, not OGM configuration; the variables are cleared here for that reason.
  // eslint-disable-next-line no-restricted-properties
  env: NodeJS.ProcessEnv = process.env,
  pid = process.pid,
): number[] {
  const count = Number(env.LISTEN_FDS);
  const ours = env.LISTEN_PID === String(pid) && Number.isInteger(count) && count > 0;
  delete env.LISTEN_PID;
  delete env.LISTEN_FDS;
  delete env.LISTEN_FDNAMES;
  return ours ? Array.from({ length: count }, (_, index) => FIRST_FD + index) : [];
}

/**
 * Listens on the inherited socket `fd` when there is one, else binds `host:port` itself. systemd keeps the inherited
 * socket open while the API restarts, so requests queue in the kernel instead of being refused (a 502 at the proxy).
 * An inherited socket on another port than `port` means the socket unit was rendered from an older `api.env`.
 */
export function listen(server: Server, { host, port, fd }: { host: string; port: number; fd?: number }): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    const listening = () => {
      server.off('error', reject);
      const actual = (server.address() as AddressInfo).port;
      if (actual === port) return resolve();
      server.close();
      reject(
        new Error(
          `inherited socket fd ${fd} listens on port ${actual}, not ${port}; re-run ops/bin/ogm-host-setup.sh after changing api.env ports`,
        ),
      );
    };
    if (fd === undefined) server.listen(port, host, listening);
    else server.listen({ fd }, listening);
  });
}
