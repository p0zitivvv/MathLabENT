import { createApiRouter, type ApiRouteHandler } from '../_lib/router.js';
import accessKeysHandler from '../_lib/routes/admin/access-keys.js';
import revokeAccessKeyHandler from '../_lib/routes/admin/access-keys/revoke.js';
import adminAuthHandler from '../_lib/routes/admin/auth.js';
import resetDeviceHandler from '../_lib/routes/admin/devices/reset.js';
import keysHandler from '../_lib/routes/admin/keys.js';
import revokeKeyHandler from '../_lib/routes/admin/keys/revoke.js';
import statsHandler from '../_lib/routes/admin/stats.js';

export const routes: Record<string, ApiRouteHandler> = {
  auth: adminAuthHandler,
  keys: keysHandler,
  'keys/revoke': revokeKeyHandler,
  stats: statsHandler,
  'access-keys': accessKeysHandler,
  'access-keys/revoke': revokeAccessKeyHandler,
  'devices/reset': resetDeviceHandler,
};

export default createApiRouter('/api/admin', routes);
