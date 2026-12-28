import { describe, expect, it } from "vitest";
import {
  multipartPrompt,
  hasCompletePreview,
  isArchivePreview,
  mergeHttpPreview,
  previewDisplayExtension,
  previewFromTorrent,
} from "./confirmationPreview";
import type { DownloadPreview } from "../services/downloadService";

const base: DownloadPreview = {
  url: "https://example.test/file.zip",
  fileName: "file.zip",
  fileSize: 128,
  mimeType: "application/zip",
  extension: "zip",
};

describe("confirmation preview", () => {
  it("keeps confirmed archive protection and never assumes an unverified file is safe",()=>{
    expect(mergeHttpPreview({...base,archiveProtection:'protected'},null,base.url).archiveProtection).toBe('protected');
    expect(mergeHttpPreview(base,null,base.url).archiveProtection).toBe('unverified');
  });
  it("recognizes a complete preview and rejects placeholder data", () => {
    expect(hasCompletePreview(base)).toBe(true);
    expect(hasCompletePreview({ ...base, fileName: "download.bin" })).toBe(
      false,
    );
  });

  it("normalizes ready and pending torrent metadata", () => {
    const ready = previewFromTorrent("magnet:?xt=urn:btih:test", {
      status: "ready",
      infoHash: "test",
      name: "release.7z",
      totalSize: 42,
      files: [],
    });
    expect(ready).toMatchObject({
      fileName: "release.7z",
      fileSize: 42,
      extension: "7z",
    });
    expect(
      previewFromTorrent("magnet:?xt=urn:btih:test", {
        status: "fetchingMetadata",
        infoHash: "test",
      }),
    ).toMatchObject({
      fileName: "Torrent Download",
      fileSize: null,
      extension: "torrent",
    });
  });

  it("keeps useful previous metadata when HTTP inspection returns placeholders", () => {
    const merged = mergeHttpPreview(
      {
        ...base,
        url: "",
        fileName: "download.bin",
        fileSize: null,
        mimeType: null,
        extension: null,
      },
      base,
      "https://fallback.test/file.zip",
    );
    expect(merged).toMatchObject({
      url: "https://fallback.test/file.zip",
      fileName: "file.zip",
      extension: "zip",
      fileSize: 128,
      mimeType: "application/zip",
    });
  });

  it("derives a visible extension when the backend omits it", () => {
    expect(previewDisplayExtension({ ...base, extension: null })).toBe("ZIP");
    expect(previewDisplayExtension(null)).toBe("ARQUIVO");
  });

  it("identifies supported archives", () => {
    expect(isArchivePreview(base)).toBe(true);
    expect(isArchivePreview({ ...base, extension: "mp4" })).toBe(false);
  });
});

it("requires an explicit multipart choice and refuses a passwordless protected RAR", () => {
  for (const name of ["jogo.part1.rar", "JOGO.PART02.RAR"]) {
    expect(multipartPrompt(name, false, " ", false).blocked).toBe(true);
    expect(multipartPrompt(name, false, "", true).plain).toBe(true);
    expect(multipartPrompt(name, true, "", true).blocked).toBe(true);
    expect(multipartPrompt(name, true, "test212", false).blocked).toBe(false);
  }
  expect(multipartPrompt("single.rar", true, "", false).blocked).toBe(false);
});
