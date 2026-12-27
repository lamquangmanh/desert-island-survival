/**
 * The client can be served under a sub-path (e.g. /desert-island-survival/).
 * Vite sets BASE_URL from the `base` option; it always ends with "/".
 */
export const APP_BASE_PATH: string = import.meta.env.BASE_URL;

/** REST prefix, relative to the site origin: "/api" or "/<game>/api". */
export const API_BASE_PATH = `${APP_BASE_PATH}api`;

/** Socket.IO path, relative to the site origin. */
export const SOCKET_PATH = `${API_BASE_PATH}/socket.io`;

/** Static model folder under the public directory. */
export function modelUrl(folder: string): string {
  return `${APP_BASE_PATH}models/${folder}/`;
}
