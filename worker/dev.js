// Only for running everything on one port at home and in tests. Never deployed.
import { api } from '../lib/api.js';
export { Room, Library } from './room.js';
export default { fetch: (req, env) => api(req, env) };
