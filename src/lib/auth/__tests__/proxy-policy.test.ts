import { describe, expect, it } from "vitest";
import { decideProxy, type ProxyInput } from "../proxy-policy";

const ADMIN = "studio-7f3k2x9q";
const base: ProxyInput = {
  pathname: "/", method: "GET", adminPath: ADMIN, hasSessionCookie: false,
  headers: new Headers({ host: "site.test" }), host: "site.test",
};
const d = (o: Partial<ProxyInput>) => decideProxy({ ...base, ...o });
const post = (extra: Partial<ProxyInput> = {}) =>
  d({ method: "POST", headers: new Headers({ host: "site.test", origin: "https://site.test" }), ...extra });

describe("Proxy routing and preliminary checks", () => {
  it("leaves public pages alone", () => {
    expect(d({ pathname: "/" })).toEqual({ type: "next", admin: false });
    expect(d({ pathname: "/projects/x" })).toEqual({ type: "next", admin: false });
    expect(d({ pathname: `/${ADMIN}-lookalike` })).toEqual({ type: "next", admin: false });
  });
  it("404s the internal admin route for everyone, even with a cookie", () => {
    expect(d({ pathname: "/admin-console" })).toEqual({ type: "notFound" });
    expect(d({ pathname: "/admin-console/login" })).toEqual({ type: "notFound" });
    expect(d({ pathname: "/admin-console/x", hasSessionCookie: true })).toEqual({ type: "notFound" });
  });
  it("404s the internal route even when ADMIN_PATH is not configured", () => {
    expect(d({ pathname: "/admin-console", adminPath: undefined })).toEqual({ type: "notFound" });
  });
  it("/login is public (no cookie needed) but hardened as an admin response", () => {
    expect(d({ pathname: "/login" })).toEqual({ type: "next", admin: true });
    expect(d({ pathname: "/login/" })).toEqual({ type: "next", admin: true });
    expect(d({ pathname: "/login", hasSessionCookie: true })).toEqual({ type: "next", admin: true });
    expect(d({ pathname: "/login", adminPath: undefined })).toEqual({ type: "next", admin: true });
  });
  it("/login-like paths are not treated as the login page", () => {
    expect(d({ pathname: "/login-help" })).toEqual({ type: "next", admin: false });
    expect(d({ pathname: "/loginx" })).toEqual({ type: "next", admin: false });
  });
  it("private URL: everything redirects to /login without a cookie", () => {
    expect(d({ pathname: `/${ADMIN}` })).toEqual({ type: "redirect", to: "/login" });
    expect(d({ pathname: `/${ADMIN}/projects/edit` })).toEqual({ type: "redirect", to: "/login" });
    expect(d({ pathname: `/${ADMIN}/login` })).toEqual({ type: "redirect", to: "/login" });
  });
  it("private URL: a cookie passes preliminary check (validity is checked by requireAdmin)", () => {
    expect(d({ pathname: `/${ADMIN}`, hasSessionCookie: true })).toEqual({ type: "next", admin: true });
  });
  it("without ADMIN_PATH configured, no private path exists", () => {
    expect(d({ pathname: `/${ADMIN}`, adminPath: undefined })).toEqual({ type: "next", admin: false });
  });
  it("admin APIs: 401 without a cookie, except the login endpoint", () => {
    expect(d({ pathname: "/api/admin/projects" })).toEqual({ type: "json", status: 401, error: "unauthorized" });
    expect(d({ pathname: "/api/admin/auth/session" })).toEqual({ type: "json", status: 401, error: "unauthorized" });
    expect(post({ pathname: "/api/admin/auth/login" })).toEqual({ type: "next", admin: true });
  });
  it("admin APIs: cross-origin mutating requests are 403, even to login", () => {
    const evil = new Headers({ host: "site.test", origin: "https://evil.test" });
    expect(post({ pathname: "/api/admin/projects", headers: evil, hasSessionCookie: true })).toMatchObject({ status: 403 });
    expect(post({ pathname: "/api/admin/auth/login", headers: evil })).toMatchObject({ status: 403 });
    expect(d({ pathname: "/api/admin/x", method: "DELETE", headers: new Headers({ host: "site.test" }), hasSessionCookie: true })).toMatchObject({ status: 403 });
  });
  it("admin APIs: same-origin mutating request with a cookie passes", () => {
    expect(post({ pathname: "/api/admin/projects", hasSessionCookie: true })).toEqual({ type: "next", admin: true });
  });
  it("GET to admin APIs is not Origin-checked (read-only), only cookie-checked", () => {
    expect(d({ pathname: "/api/admin/auth/session", hasSessionCookie: true })).toEqual({ type: "next", admin: true });
  });
});