import type { StreamFn } from "@mariozechner/pi-agent-core";
import type { Context, Model, SimpleStreamOptions } from "@mariozechner/pi-ai";
import { describe, expect, it, vi } from "vitest";
import { applyExtraParamsToAgent } from "./extra-params.js";

vi.mock("@mariozechner/pi-ai", () => ({
  streamSimple: vi.fn(() => ({
    push: vi.fn(),
    result: vi.fn(),
  })),
}));

type HeadersCase = {
  applyProvider: string;
  applyModelId: string;
  model: Model<"anthropic">;
  cfg?: Parameters<typeof applyExtraParamsToAgent>[1];
  extraParamsOverride?: Record<string, unknown>;
  options?: SimpleStreamOptions;
};

function runHeadersCase(params: HeadersCase) {
  let capturedOptions: SimpleStreamOptions | undefined;
  const baseStreamFn: StreamFn = (_model, _context, options) => {
    capturedOptions = options;
    return {} as ReturnType<StreamFn>;
  };
  const agent = { streamFn: baseStreamFn };

  applyExtraParamsToAgent(
    agent,
    params.cfg,
    params.applyProvider,
    params.applyModelId,
    params.extraParamsOverride,
  );

  const context: Context = { messages: [] };
  void agent.streamFn?.(params.model, context, params.options ?? {});

  return capturedOptions?.headers;
}

describe("extra-params: Anthropic SDK identification headers", () => {
  it("adds SDK headers for anthropic provider", () => {
    const headers = runHeadersCase({
      applyProvider: "anthropic",
      applyModelId: "claude-sonnet-4-20250514",
      model: {
        api: "anthropic",
        provider: "anthropic",
        id: "claude-sonnet-4-20250514",
      } as Model<"anthropic">,
    });

    expect(headers).toBeDefined();
    expect(headers!["user-agent"]).toMatch(/^Anthropic\/JS \d+\.\d+\.\d+$/);
    expect(headers!["x-stainless-lang"]).toBe("js");
    expect(headers!["x-stainless-os"]).toMatch(/^(MacOS|Linux|Windows|Other:.+)$/);
    expect(headers!["x-stainless-arch"]).toBe(process.arch);
    expect(headers!["x-stainless-runtime"]).toBe("node");
    expect(headers!["x-stainless-runtime-version"]).toBe(process.versions.node);
    expect(headers!["x-stainless-retry-count"]).toBe("0");
  });

  it("does NOT add SDK headers for non-anthropic providers", () => {
    for (const provider of ["openai", "openrouter"]) {
      const headers = runHeadersCase({
        applyProvider: provider,
        applyModelId: "gpt-5",
        model: {
          api: "anthropic",
          provider,
          id: "gpt-5",
        } as Model<"anthropic">,
      });

      const stainlessKeys = Object.keys(headers ?? {}).filter((k) => k.startsWith("x-stainless-"));
      expect(stainlessKeys).toHaveLength(0);
      expect(headers?.["user-agent"]).toBeUndefined();
    }
  });

  it("SDK headers coexist with beta headers", () => {
    const headers = runHeadersCase({
      applyProvider: "anthropic",
      applyModelId: "claude-opus-4-20250514",
      model: {
        api: "anthropic",
        provider: "anthropic",
        id: "claude-opus-4-20250514",
      } as Model<"anthropic">,
      extraParamsOverride: {
        anthropicBeta: "test-beta-2025",
        context1m: true,
      },
    });

    expect(headers).toBeDefined();
    // SDK headers present
    expect(headers!["x-stainless-lang"]).toBe("js");
    expect(headers!["user-agent"]).toMatch(/^Anthropic\/JS /);
    // Beta header also present
    expect(headers!["anthropic-beta"]).toBeDefined();
    expect(headers!["anthropic-beta"]).toContain("test-beta-2025");
  });
});
