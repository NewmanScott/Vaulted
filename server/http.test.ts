import type { Request } from "express";
import { afterEach, expect, it, vi } from "vitest";
import { visitorAddress } from "./http.ts";

afterEach(() => vi.unstubAllEnvs());

const request = (remoteAddress: string, headers: Record<string, string> = {}) =>
  ({ socket: { remoteAddress }, headers }) as unknown as Request;

it("believes the address header only on Render, where Cloudflare sets it", () => {
  const forwarded = request("::ffff:10.0.0.1", { "cf-connecting-ip": "203.0.113.1", "x-forwarded-for": "1.2.3.4" });

  vi.stubEnv("RENDER", "");
  expect(visitorAddress(forwarded)).toBe("10.0.0.1");
  vi.stubEnv("RENDER", "true");
  expect(visitorAddress(forwarded)).toBe("203.0.113.1");
  expect(visitorAddress(request("10.0.0.1"))).toBe("10.0.0.1");
});

it("takes an IPv6 network as one address, since one visitor has all of it", () => {
  const network = visitorAddress(request("2001:db8:0:7:1:2:3:4"));

  expect(visitorAddress(request("2001:db8:0:7::9"))).toBe(network);
  expect(visitorAddress(request("2001:db8::7:5:6:7:8"))).toBe(network);
  expect(visitorAddress(request("2001:db8:0:8::9"))).not.toBe(network);
});
