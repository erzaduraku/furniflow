import type { Pin } from "../../pins";

const MAX_PX = 1600;

/** The stop's picture with the numbered pin drawn on it, so the workshop sees the exact spot. */
export async function pictureWithPin(image: HTMLImageElement, pin: Pin | null, number: number): Promise<File> {
  const scale = Math.min(1, MAX_PX / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  if (pin) {
    const style = getComputedStyle(document.documentElement);
    const radius = canvas.width / 22;
    const at = { x: pin.x * canvas.width, y: pin.y * canvas.height };
    context.beginPath();
    context.arc(at.x, at.y, radius, 0, Math.PI * 2);
    context.fillStyle = style.getPropertyValue("--primary");
    context.fill();
    context.lineWidth = radius / 5;
    context.strokeStyle = style.getPropertyValue("--primary-foreground");
    context.stroke();
    context.fillStyle = style.getPropertyValue("--primary-foreground");
    context.font = `700 ${Math.round(radius * 1.1)}px sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(number), at.x, at.y);
  }

  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  // Safari cannot write webp and answers with a large png instead.
  const webp = await encode("image/webp");
  const blob = webp?.type === "image/webp" ? webp : await encode("image/jpeg");
  if (!blob) throw new Error("picture");
  return new File([blob], blob.type === "image/webp" ? "ndalesa.webp" : "ndalesa.jpg", { type: blob.type });
}
