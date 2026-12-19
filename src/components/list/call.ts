/** Talks to one of the site's own endpoints and returns its answer, or throws what it said went wrong. */
export async function call<T = unknown>(method: string, url: string, body?: unknown, keepalive = false): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "same-origin",
    keepalive,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || data == null) throw new Error(data?.error ?? "Something went wrong. Try again in a moment.");
  return data;
}

const MAX_SIDE = 1400;

/** Shrinks a picture in the browser and stores it. Returns the address it can be shown from. */
export async function uploadPicture(file: Blob): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That doesn’t look like a picture.");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  // Photos have no see-through parts, but drawings might; give those a paper background.
  ctx.fillStyle = "#fbf8f1";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("That picture couldn’t be read.");
  const res = await fetch("/api/images", { method: "POST", credentials: "same-origin", headers: { "content-type": "image/jpeg" }, body: blob });
  const data = (await res.json().catch(() => null)) as { image?: string; error?: string } | null;
  if (!res.ok || !data?.image) throw new Error(data?.error ?? "That picture couldn’t be added.");
  return data.image;
}
