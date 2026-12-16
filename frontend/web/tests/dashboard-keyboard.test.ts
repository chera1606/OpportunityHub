import { describe, expect, it } from "vitest";
import { resolveDashboardKeyAction } from "@/lib/use-dashboard-keyboard";

describe("resolveDashboardKeyAction", () => {
  it("focuses search on / outside editable fields", () => {
    expect(resolveDashboardKeyAction({ key: "/" })).toBe("search");
    expect(
      resolveDashboardKeyAction({ key: "/", inEditable: true })
    ).toBe("none");
  });

  it("opens shortcuts on ? outside editable fields", () => {
    expect(resolveDashboardKeyAction({ key: "?" })).toBe("shortcuts");
    expect(
      resolveDashboardKeyAction({ key: "?", inEditable: true })
    ).toBe("none");
  });

  it("navigates with j/k regardless of arrow context", () => {
    expect(resolveDashboardKeyAction({ key: "j" })).toBe("next");
    expect(resolveDashboardKeyAction({ key: "k" })).toBe("prev");
    expect(
      resolveDashboardKeyAction({ key: "j", arrowNavAllowed: false })
    ).toBe("next");
  });

  it("only maps arrow keys to navigation when arrow context allows", () => {
    expect(
      resolveDashboardKeyAction({ key: "ArrowDown", arrowNavAllowed: true })
    ).toBe("next");
    expect(
      resolveDashboardKeyAction({ key: "ArrowUp", arrowNavAllowed: true })
    ).toBe("prev");
    expect(
      resolveDashboardKeyAction({ key: "ArrowDown", arrowNavAllowed: false })
    ).toBe("none");
    expect(
      resolveDashboardKeyAction({ key: "ArrowUp", arrowNavAllowed: false })
    ).toBe("none");
  });

  it("suspends every shortcut while a modal dialog is open", () => {
    for (const key of ["/", "?", "j", "k", "s", "Enter", "ArrowDown"]) {
      expect(
        resolveDashboardKeyAction({
          key,
          modalOpen: true,
          arrowNavAllowed: true,
        })
      ).toBe("none");
    }
  });

  it("ignores events already handled via preventDefault", () => {
    expect(
      resolveDashboardKeyAction({ key: "Enter", defaultPrevented: true })
    ).toBe("none");
    expect(
      resolveDashboardKeyAction({ key: "j", defaultPrevented: true })
    ).toBe("none");
  });

  it("does nothing inside editable fields", () => {
    for (const key of ["j", "k", "s", "Enter"]) {
      expect(
        resolveDashboardKeyAction({ key, inEditable: true })
      ).toBe("none");
    }
  });

  it("saves on s and opens original on Enter outside interactive controls", () => {
    expect(resolveDashboardKeyAction({ key: "s" })).toBe("save");
    expect(resolveDashboardKeyAction({ key: "Enter" })).toBe("open-original");
  });

  it("does not open the original when Enter targets a button, link, or option", () => {
    expect(
      resolveDashboardKeyAction({ key: "Enter", onInteractiveControl: true })
    ).toBe("none");
  });

  it("returns none for unrelated keys", () => {
    expect(resolveDashboardKeyAction({ key: "x" })).toBe("none");
    expect(resolveDashboardKeyAction({ key: "Escape" })).toBe("none");
  });
});
