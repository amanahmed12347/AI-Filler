export function respond(res, status, message, data) {
  const body = { success: status < 400, message, timestamp: new Date().toISOString() };
  if (data !== undefined) body.data = data;
  return res.status(status).json(body);
}
