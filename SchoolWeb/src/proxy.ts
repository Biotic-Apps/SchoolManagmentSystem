import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth-cookie-names";
import { buildCsp } from "@/lib/csp";

const isDev = process.env.NODE_ENV === "development";

/**
 * First path segment of every portal route (the folders under app/(portal); NAV_CATALOGUE routes).
 * Only these send an anonymous visitor to /login. Public pages and unknown paths render normally, so an
 * unknown URL answers 404 from app/not-found.tsx instead of a soft redirect to /login (audit W4).
 * A portal folder missing here still cannot leak data: SessionGate redirects on the client and every
 * API call needs a token. Keep this list in step with app/(portal).
 */
const PORTAL_SEGMENTS = new Set([
  "accounts", "activities", "admissions", "approvals", "attendance", "branches", "certificates", "classes",
  "complaints", "dashboard", "diary", "exams", "expenses", "fees", "guardians", "health", "homework",
  "inventory", "meetings", "messages", "my-salary", "notices", "payroll", "pickup", "profile", "progress",
  "question-bank", "reports", "roles", "schools", "sessions", "settings", "staff", "students", "timetable",
  "users",
]);

// /admissions/<schoolCode>: public application form and status check (API: public-admissions.controller, @Public).
// Only that shape is public; "/admissions" itself is the staff Admissions module (audit W5).
const PUBLIC_APPLICANT_PATH = /^\/admissions\/[^/]+\/?$/;

// iOS asks for these fixed names whatever the page links; serve the generated app/apple-icon.tsx (audit W4).
const APPLE_TOUCH_ICONS = new Set(["/apple-touch-icon.png", "/apple-touch-icon-precomposed.png"]);

function needsSignIn(request: NextRequest): boolean {
  if (request.cookies.has(SESSION_COOKIE)) return false;
  const { pathname } = request.nextUrl;
  if (PUBLIC_APPLICANT_PATH.test(pathname)) return false;
  return PORTAL_SEGMENTS.has(pathname.split("/")[1] ?? "");
}

function loginRedirect(request: NextRequest): NextResponse {
  const url = new URL("/login", request.url);
  const { pathname, search } = request.nextUrl;
  if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export function proxy(request: NextRequest) {
  if (APPLE_TOUCH_ICONS.has(request.nextUrl.pathname)) {
    return NextResponse.rewrite(new URL("/apple-icon", request.url));
  }
  if (needsSignIn(request)) return loginRedirect(request);

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, isDev);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
