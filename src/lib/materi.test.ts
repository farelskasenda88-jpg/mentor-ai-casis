import { test } from "node:test";
import assert from "node:assert/strict";
import { driveEmbed, isHttpsUrl, youtubeEmbed } from "./materi";

test("youtubeEmbed", () => {
  const e = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ";
  assert.equal(youtubeEmbed("https://youtu.be/dQw4w9WgXcQ"), e);
  assert.equal(youtubeEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10"), e);
  assert.equal(youtubeEmbed("https://m.youtube.com/shorts/dQw4w9WgXcQ"), e);
  assert.equal(youtubeEmbed("https://evil.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(youtubeEmbed("bukan url"), null);
});

test("driveEmbed & isHttpsUrl", () => {
  assert.equal(
    driveEmbed("https://drive.google.com/file/d/1abcDEF_ghijkl/view?usp=sharing"),
    "https://drive.google.com/file/d/1abcDEF_ghijkl/preview",
  );
  assert.equal(driveEmbed("https://example.com"), null);
  assert.equal(isHttpsUrl("https://a.b"), true);
  assert.equal(isHttpsUrl("http://a.b"), false);
  assert.equal(isHttpsUrl("javascript:alert(1)"), false);
});
