import { handler } from "../server.js";
export default function api(req, res) {
  const url = new URL(req.url, "http://localhost");
  const route = url.searchParams.get("route");
  if (route !== null) req.url = "/" + route;
  else if (url.pathname === "/api/index") req.url = "/";
  return handler(req, res);
}
