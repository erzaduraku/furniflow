// Decodes the film once, off the main thread: every frame becomes a JPEG blob (the video element is never scrubbed).

import { FILM_HEIGHT, FILM_WIDTH } from "../types";

export type DecodeMessage = { index: number; blob: Blob } | { done: true } | { failed: true };

self.onmessage = async (event: MessageEvent<{ url: string }>) => {
  const post = (message: DecodeMessage) => self.postMessage(message);
  try {
    const { BufferSource, Input, MP4, VideoSampleSink } = await import("mediabunny");
    const response = await fetch(event.data.url);
    if (!response.ok) throw new Error("fetch");
    const input = new Input({ source: new BufferSource(await response.arrayBuffer()), formats: [MP4] });
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error("track");
    const canvas = new OffscreenCanvas(FILM_WIDTH, FILM_HEIGHT);
    const context = canvas.getContext("2d")!;
    let index = 0;
    for await (const sample of new VideoSampleSink(track).samples()) {
      sample.draw(context, 0, 0, FILM_WIDTH, FILM_HEIGHT);
      sample.close();
      post({ index: index++, blob: await canvas.convertToBlob({ type: "image/jpeg", quality: 0.86 }) });
    }
    post({ done: true });
  } catch {
    post({ failed: true });
  }
};
