import type { UserModelMessage } from "ai";

import type { LlmImagePart } from "./types.js";

export function createUserMessage(text: string, images: readonly LlmImagePart[] = []): UserModelMessage {
  if (images.length === 0) {
    return { role: "user", content: text };
  }

  return {
    role: "user",
    content: [
      ...(text.length > 0 ? [{ type: "text" as const, text }] : []),
      ...images.map((image) => ({
        type: "image" as const,
        image: image.data,
        mediaType: image.mediaType,
      })),
    ],
  };
}
