import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";

describe("App", () => {
  it("renders The Tribunal heading and invariants", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      })
    );

    render(<App />);
    expect(screen.getByRole("heading", { name: "The Tribunal" })).toBeInTheDocument();
    expect(screen.getByText(/Verdicts stay separate/i)).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
