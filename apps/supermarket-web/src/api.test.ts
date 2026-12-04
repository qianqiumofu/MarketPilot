import { afterEach, describe, expect, it, vi } from "vitest";
import { api, json, setAdminToken } from "./api";
afterEach(() => { setAdminToken(""); vi.unstubAllGlobals(); });
it("attaches the administrator token and clears it on logout", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, headers: new Headers(), json: async () => ({}) });
  vi.stubGlobal("fetch", fetchMock);
  setAdminToken(" secret-token ");
  await api("/settings/ai");
  expect(fetchMock.mock.calls[0][1].headers.get("Authorization")).toBe("Bearer secret-token");
  setAdminToken("");
  await api("/settings/ai");
  expect(fetchMock.mock.calls[1][1].headers.has("Authorization")).toBe(false);
});
it("reports authentication errors without echoing credentials", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ detail: "请提供有效的管理员令牌" }) }));
  await expect(api("/settings/ai")).rejects.toThrow("请提供有效的管理员令牌");
});
describe("supermarket api helper",()=>{it("serializes a request",()=>{expect(json({category_id:"fruit"}).body).toBe('{"category_id":"fruit"}')})});
