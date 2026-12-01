/* eslint-disable @next/next/no-img-element */
/** Round profile picture with the person's initial as the fallback. */
export function Avatar({
  src,
  initial,
  size = 40,
  className,
}: {
  src?: string | null;
  initial: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={"avatar" + (className ? " " + className : "")}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" width={size} height={size} /> : initial}
    </span>
  );
}
