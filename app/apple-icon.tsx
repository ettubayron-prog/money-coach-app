import { drawIcon } from "./icon";

// iPhone home-screen icon: same drawing, Apple's 180px size.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";
export default function AppleIcon() {
  return drawIcon(size);
}
