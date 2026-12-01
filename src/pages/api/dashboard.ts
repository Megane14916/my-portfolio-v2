import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { dashboardResponse } from "../../lib/dashboard/server/dashboard";

export const prerender = false;

export const GET: APIRoute = ({ request, locals }) => dashboardResponse(request, env, locals.cfContext);
