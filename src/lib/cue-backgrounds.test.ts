// @vitest-environment jsdom
import { expect, it } from "vitest";
import { cueArtwork, setCueBackgrounds } from "./cue-backgrounds";

it("resolves the stored moving-light symbol without displaying its identifier", () => {
  const icon = cueArtwork("icon:fixture-type/profile-moving-light");
  expect(decodeURIComponent(icon.glyph!)).toContain("<title>fixture type profile moving light</title>");
  expect(icon.text).toBeUndefined();
  expect(cueArtwork("icon:missing")).toEqual({});
  expect(cueArtwork("★")).toEqual({ text: "★" });
});

it("allows an embedded image but never an external reference", () => {
  const image = "data:image/png;base64,AAAA";
  expect(cueArtwork("icon:future/symbol", image)).toEqual({ image });
  expect(cueArtwork(null, "https://example.test/")).toEqual({});
});

it("remembers the local display preference independently of playback state", () => {
  setCueBackgrounds(false);
  expect(localStorage.getItem("tosklight.cueBackgrounds")).toBe("off");
  setCueBackgrounds(true);
  expect(localStorage.getItem("tosklight.cueBackgrounds")).toBe("on");
});
