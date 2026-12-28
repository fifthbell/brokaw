import { createRequire } from "node:module";
import { Ajv2020 } from "ajv/dist/2020.js";
import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ignoredInputCounts } from "./ignored-input.js";
import { addContractFormats } from "./json-schema-formats.js";
import { liveProgramReleaseFiles } from "./live-program-release.js";
import { liveProgramPageFiles } from "./renderer.node.js";
import { version } from "./version.js";

const require = createRequire(import.meta.url);
const inputSchema =
  require("./schemas/live-program-release-input.schema.json") as object;

describe("live-program release renderable", () => {
  it("preserves legacy bundle output and appends the configured canonical pointer last", () => {
    const legacyFiles = liveProgramPageFiles();
    const release = liveProgramReleaseFiles({
      programId: "fifthbell",
      apiBaseUrl: "https://api.example.test/program/fifthbell",
    });

    expect(legacyFiles.some((file) => file.key === "index.html")).toBe(true);
    expect(legacyFiles.some((file) => file.key.startsWith("html/"))).toBe(
      false,
    );
    expect(release.at(-1)?.key).toBe("html/program.html");
    expect(
      release
        .slice(0, -1)
        .every((file) => file.key.startsWith(`html/program-releases/${version}/`)),
    ).toBe(true);

    const canonical = release.at(-1)?.body.toString("utf8") ?? "";
    expect(canonical).toContain(`<base href="./program-releases/${version}/">`);
    expect(canonical).toContain(
      'window.__FIFTHBELL_LIVE_PROGRAM_CONFIG__={"programId":"fifthbell","apiBaseUrl":"https://api.example.test/program/fifthbell"}',
    );
  });

  it("names the pointer as the stable page in the released manifest only", () => {
    const manifestOf = (files: { key: string; body: Buffer }[], key: string) =>
      JSON.parse(files.find((file) => file.key === key)!.body.toString("utf8"));
    const bundled = manifestOf(liveProgramPageFiles(), "live-program-manifest.json");
    const release = liveProgramReleaseFiles({
      programId: "fifthbell",
      apiBaseUrl: "https://api.example.test/program/fifthbell",
    });
    const releaseKey = `html/program-releases/${version}/live-program-manifest.json`;
    const released = manifestOf(release, releaseKey);

    expect(bundled).not.toHaveProperty("stableEntrypoint");
    expect(released).toEqual({ ...bundled, stableEntrypoint: "../../program.html" });
    // The stable page is the pointer this release writes, on the same origin as the manifest.
    expect(
      new URL(released.stableEntrypoint, `https://cdn.example.test/${releaseKey}`).pathname,
    ).toBe(`/${release.at(-1)?.key}`);
    // Every other release file is the bundle's own, byte for byte.
    for (const file of liveProgramPageFiles().filter((entry) => entry.key !== "live-program-manifest.json")) {
      expect(
        release.find((entry) => entry.key === `html/program-releases/${version}/${file.key}`)?.body.equals(file.body),
      ).toBe(true);
    }
  });

  it("rejects unsafe or incomplete runtime configuration before producing files", () => {
    expect(() => liveProgramReleaseFiles(null as any)).toThrow("live-program release input must be an object");
    expect(() => liveProgramReleaseFiles([] as any)).toThrow("live-program release input must be an object");
    expect(() => liveProgramReleaseFiles("string" as any)).toThrow("live-program release input must be an object");
    expect(() => liveProgramReleaseFiles({ programId: "fifthbell" } as any)).toThrow(
      "live-program release input requires apiBaseUrl and programId",
    );
    expect(() => liveProgramReleaseFiles({ apiBaseUrl: "https://api.example.test" } as any)).toThrow(
      "live-program release input requires apiBaseUrl and programId",
    );
    expect(() =>
      liveProgramReleaseFiles({
        programId: 123 as any,
        apiBaseUrl: "https://api.example.test",
      }),
    ).toThrow("programId is invalid");
    expect(() =>
      liveProgramReleaseFiles({
        programId: "a".repeat(129),
        apiBaseUrl: "https://api.example.test",
      }),
    ).toThrow("programId is invalid");
    expect(() =>
      liveProgramReleaseFiles({
        programId: "fifthbell",
        apiBaseUrl: 123 as any,
      }),
    ).toThrow("live-program apiBaseUrl must be an absolute URL");
    expect(() =>
      liveProgramReleaseFiles({
        programId: "fifthbell",
        apiBaseUrl: "not a valid url",
      }),
    ).toThrow("live-program apiBaseUrl must be an absolute URL");
    expect(() =>
      liveProgramReleaseFiles({
        programId: "fifthbell",
        apiBaseUrl: "http://api.example.test",
      }),
    ).toThrow("must use HTTPS outside local development");
    expect(() =>
      liveProgramReleaseFiles({
        programId: "fifthbell",
        apiBaseUrl: "https://user:pass@api.example.test",
      }),
    ).toThrow("cannot contain credentials, query parameters, or a fragment");
    expect(() =>
      liveProgramReleaseFiles({
        programId: "fifthbell",
        apiBaseUrl: "https://api.example.test?param=1",
      }),
    ).toThrow("cannot contain credentials, query parameters, or a fragment");
    expect(() =>
      liveProgramReleaseFiles({
        programId: "fifthbell",
        apiBaseUrl: "https://api.example.test#section",
      }),
    ).toThrow("cannot contain credentials, query parameters, or a fragment");
    expect(() =>
      liveProgramReleaseFiles({
        programId: "../other",
        apiBaseUrl: "https://api.example.test",
      }),
    ).toThrow("programId is invalid");
  });

  it("ignores and counts input members it does not know, and keeps them off the page (gaulatti/ariston#217)", () => {
    const before = ignoredInputCounts().live_program_release_field;
    const release = liveProgramReleaseFiles({
      programId: "fifthbell",
      apiBaseUrl: "https://api.example.test/program/fifthbell",
      extraProp: true,
    } as any);
    expect(ignoredInputCounts().live_program_release_field - before).toBe(1);
    const canonical = release.at(-1)?.body.toString("utf8") ?? "";
    expect(canonical).toContain(
      'window.__FIFTHBELL_LIVE_PROGRAM_CONFIG__={"programId":"fifthbell","apiBaseUrl":"https://api.example.test/program/fifthbell"}',
    );
    expect(canonical).not.toContain("extraProp");
  });

  it("preserves the existing local-development HTTP exception", () => {
    expect(() =>
      liveProgramReleaseFiles({
        programId: "fifthbell",
        apiBaseUrl: "http://127.0.0.1:3000/program/fifthbell",
      }),
    ).not.toThrow();
  });

  it("keeps the packaged input schema aligned with runtime URL policy", () => {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addContractFormats(ajv);
    const validate = ajv.compile(inputSchema);

    expect(
      validate({
        programId: "fifthbell",
        apiBaseUrl: "https://api.example.test/program/fifthbell",
      }),
    ).toBe(true);
    expect(
      validate({
        programId: "fifthbell",
        apiBaseUrl: "http://localhost:3000/program/fifthbell",
      }),
    ).toBe(true);
    expect(
      validate({
        programId: "fifthbell",
        apiBaseUrl: "https://api.example.test/program/fifthbell",
        extraProp: true,
      }),
    ).toBe(true);
    expect(
      validate({
        programId: "fifthbell",
        apiBaseUrl: "http://api.example.test/program/fifthbell",
      }),
    ).toBe(false);
    expect(
      validate({
        programId: "fifthbell",
        apiBaseUrl: "https://user:password@api.example.test/program",
      }),
    ).toBe(false);
  });

  it("refuses a bundle whose index.html has no <head>", () => {
    const realRead = fs.readFileSync.bind(fs);
    const readSpy = vi.spyOn(fs, "readFileSync").mockImplementation(((path: any, options: any) => {
      const contents = realRead(path, options);
      return String(path).endsWith("index.html")
        ? Buffer.from("<html><body>No head</body></html>")
        : contents;
    }) as typeof fs.readFileSync);
    try {
      expect(() =>
        liveProgramReleaseFiles({
          programId: "fifthbell",
          apiBaseUrl: "https://api.example.test",
        }),
      ).toThrow("live-program index.html is missing <head>");
    } finally {
      readSpy.mockRestore();
    }
  });

  it("throws when bundle is missing index.html", () => {
    const realReaddir = fs.readdirSync.bind(fs);
    const readdirSpy = vi.spyOn(fs, "readdirSync").mockImplementation(((p: any, opts: any) => {
      const res = realReaddir(p, opts);
      if (Array.isArray(res)) {
        return res.filter((item: any) => item.name !== "index.html");
      }
      return res;
    }) as any);
    try {
      expect(() =>
        liveProgramReleaseFiles({
          programId: "fifthbell",
          apiBaseUrl: "https://api.example.test",
        }),
      ).toThrow("live-program bundle is missing index.html");
    } finally {
      readdirSpy.mockRestore();
    }
  });
});
