import { api } from '../../lib/api.js';
export const onRequest = ({ request, env }) => (env.ROOMS && env.LIBRARY ? api(request, env) : Response.json({ error: 'e_server' }, { status: 503 }));
