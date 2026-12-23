import { useEffect, useState } from "react";

export function scoreColor(value?: number): string {
  const score = Number.isFinite(value)
    ? Math.max(0, Math.min(100, Math.round(value as number)))
    : 0;
  if (score >= 80) return "text-green-700 dark:text-green-400";
  if (score >= 50) return "text-amber-700 dark:text-amber-400";
  return "text-red-700 dark:text-red-400";
}

function scoreStrokeClass(score: number): string {
  if (score >= 80) return "stroke-green-600 dark:stroke-green-400";
  if (score >= 50) return "stroke-amber-600 dark:stroke-amber-400";
  return "stroke-red-600 dark:stroke-red-400";
}

interface ScoreRingProps {
  value?: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export default function ScoreRing({
  value,
  size = 84,
  strokeWidth = 7,
  label,
}: ScoreRingProps) {
  const clamped = Number.isFinite(value)
    ? Math.max(0, Math.min(100, Math.round(value as number)))
    : 0;

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const [animatedOffset, setAnimatedOffset] = useState(circumference);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setAnimatedOffset(offset);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [offset]);

  const ariaLabel = label
    ? `${label} score ${clamped} out of 100`
    : `Score ${clamped} out of 100`;

  const fontSizeClass =
    size >= 120 ? "text-3xl" : size >= 72 ? "text-lg" : "text-sm";

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={ariaLabel}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-zinc-200 dark:stroke-zinc-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={animatedOffset}
          className={`${scoreStrokeClass(clamped)} transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none`}
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-bold tabular-nums ${fontSizeClass} ${scoreColor(clamped)}`}
      >
        {clamped}
      </span>
    </div>
  );
}
