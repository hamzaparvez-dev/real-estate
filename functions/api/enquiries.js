import { runNodeHandler } from '../_lib/adapter.js';
import handler from '../_lib/handlers/enquiries.js';

export async function onRequest(context) {
  return runNodeHandler(handler, context.request, context.env);
}
