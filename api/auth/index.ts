import { createApiRouter, type ApiRouteHandler } from '../_lib/router.js';
import activateHandler from '../_lib/routes/auth/activate.js';
import loginOptionsHandler from '../_lib/routes/auth/login/options.js';
import loginVerifyHandler from '../_lib/routes/auth/login/verify.js';
import logoutHandler from '../_lib/routes/auth/logout.js';
import registerDeviceHandler from '../_lib/routes/auth/register-device.js';
import sessionHandler from '../_lib/routes/auth/session.js';

export const routes: Record<string, ApiRouteHandler> = {
  activate: activateHandler,
  'register-device': registerDeviceHandler,
  session: sessionHandler,
  logout: logoutHandler,
  'login/options': loginOptionsHandler,
  'login/verify': loginVerifyHandler,
};

export default createApiRouter('/api/auth', routes);
