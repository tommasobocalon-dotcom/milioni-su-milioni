import { describe, expect, it } from "vitest";
import { neighbourProvinces, photoFocus, PROJECT_PHOTOS, projectPhotosError, videoEmbedUrl } from "./extras";

describe("neighbourProvinces", () => {
  it("dà le province venete confinanti", () => {
    expect(neighbourProvinces("VE").sort()).toEqual(["PD", "RO", "TV"]);
    expect(neighbourProvinces("BL").sort()).toEqual(["TV", "VI"]);
  });

  it("è simmetrica: se A confina con B, B confina con A", () => {
    for (const code of ["VE", "PD", "TV", "VI", "VR", "BL", "RO"]) {
      for (const n of neighbourProvinces(code)) expect(neighbourProvinces(n)).toContain(code);
    }
  });

  it("nessuna provincia per una sigla sconosciuta", () => {
    expect(neighbourProvinces("XX")).toEqual([]);
  });
});

describe("videoEmbedUrl", () => {
  it("YouTube, anche con link corti, nella versione senza cookie", () => {
    expect(videoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://youtu.be/dQw4w9WgXcQ?t=10")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });

  it("YouTube Shorts, live, embed e dal telefono (17/12/2026: prima il video non compariva)", () => {
    expect(videoEmbedUrl("https://youtube.com/shorts/dQw4w9WgXcQ?si=abc")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://www.youtube.com/live/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://www.youtube.com/shorts/")).toBeNull();
  });

  it("Vimeo", () => {
    expect(videoEmbedUrl("https://vimeo.com/76979871")).toBe("https://player.vimeo.com/video/76979871");
    expect(videoEmbedUrl("https://player.vimeo.com/video/76979871")).toBe("https://player.vimeo.com/video/76979871");
  });

  it("rifiuta tutto il resto", () => {
    expect(videoEmbedUrl("https://example.com/video.mp4")).toBeNull();
    expect(videoEmbedUrl("javascript:alert(1)")).toBeNull();
    expect(videoEmbedUrl("https://www.youtube.com/watch?v=<script>")).toBeNull();
    expect(videoEmbedUrl("non un link")).toBeNull();
  });
});

describe("projectPhotosError", () => {
  it("vuole da 2 a 8 foto per progetto", () => {
    expect(PROJECT_PHOTOS).toEqual({ min: 2, max: 8 });
    expect(projectPhotosError(0)).toBe("Carica almeno 2 foto del lavoro");
    expect(projectPhotosError(1)).toBe("Carica almeno 2 foto del lavoro");
    expect(projectPhotosError(2)).toBeNull();
    expect(projectPhotosError(8)).toBeNull();
    expect(projectPhotosError(9)).toBe("Al massimo 8 foto per progetto");
  });
});

describe("photoFocus", () => {
  it("accetta un punto in percentuale e lo arrotonda", () => {
    expect(photoFocus("50% 30%")).toBe("50% 30%");
    expect(photoFocus("0% 100%")).toBe("0% 100%");
  });

  it("tutto il resto torna al centro", () => {
    expect(photoFocus(undefined)).toBe("50% 50%");
    expect(photoFocus("")).toBe("50% 50%");
    expect(photoFocus("101% 20%")).toBe("50% 50%");
    expect(photoFocus("50% 30%; background:red")).toBe("50% 50%");
    expect(photoFocus("left top")).toBe("50% 50%");
  });
});
