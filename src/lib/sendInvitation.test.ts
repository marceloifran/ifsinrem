import { afterEach, describe, expect, it, vi } from "vitest";
import handler, { invitationEmail } from "../../api/send-invitation";

const token = "3f0c1f9e-1111-4222-8333-444455556666";

async function call(req: object) {
  const res = {
    code: 0, body: null as unknown,
    status(code: number) { this.code = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
  await handler(req, res);
  return res;
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("send-invitation", () => {
  it("escribe solo al correo guardado en la invitación", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(200, { email: "ana@obra.com", company_name: "Obra & Cía" }))
      .mockResolvedValueOnce(reply(200, { id: "1" }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await call({ method: "POST", body: { token, to: "otro@x.com" } });
    expect(res.code).toBe(200);
    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe("https://api.resend.com/emails");
    const sent = JSON.parse(options.body);
    expect(sent.to).toEqual(["ana@obra.com"]);
    expect(sent.text).toContain(`/auth?invite=${token}`);
  });

  it("no manda nada si la invitación no existe o el token no es válido", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const fetchMock = vi.fn().mockResolvedValue(reply(200, null));
    vi.stubGlobal("fetch", fetchMock);
    expect((await call({ method: "POST", body: { token } })).code).toBe(404);
    expect((await call({ method: "POST", body: { token: "x" } })).code).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("avisa si falta la clave o si Resend rechaza el envío", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await call({ method: "POST", body: { token } })).body).toEqual({ error: "not_configured" });
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(reply(200, { email: "a@b.co", company_name: "X" }))
      .mockResolvedValueOnce(reply(403, { message: "domain is not verified" })));
    expect((await call({ method: "POST", body: { token } })).code).toBe(502);
  });

  it("escapa el nombre de la empresa", () => {
    expect(invitationEmail("<b>Ñandú</b>", "https://x.y").html).toContain("&lt;b&gt;Ñandú&lt;/b&gt;");
  });
});
