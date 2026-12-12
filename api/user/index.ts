import { createApiRouter, type ApiRouteHandler } from '../_lib/router.js';
import activateAccessHandler from '../_lib/routes/user/access/activate.js';
import userLoginHandler from '../_lib/routes/user/auth/login.js';
import userLogoutHandler from '../_lib/routes/user/auth/logout.js';
import userRegisterHandler from '../_lib/routes/user/auth/register.js';
import userSessionHandler from '../_lib/routes/user/auth/session.js';

export const routes: Record<string, ApiRouteHandler> = {
  'auth/register': userRegisterHandler,
  'auth/login': userLoginHandler,
  'auth/logout': userLogoutHandler,
  'auth/session': userSessionHandler,
  'access/activate': activateAccessHandler,
};

export default createApiRouter('/api/user', routes);
