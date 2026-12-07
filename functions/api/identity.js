import { runNodeHandler } from '../_lib/adapter.js';
import handler from '../_lib/handlers/identity.js';

export async function onRequest(context) {
  return runNodeHandler(handler, context.request, context.env);
}
