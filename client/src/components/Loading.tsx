interface LoadingProps {
  label?: string;
}

export default function Loading({ label }: LoadingProps) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 px-4">
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-stone-300 border-t-teal-600 dark:border-stone-700 dark:border-t-teal-400"
        role="status"
        aria-label={label || "Loading"}
      />
      {label ? (
        <p className="text-sm text-stone-600 dark:text-stone-400">{label}</p>
      ) : null}
    </div>
  );
}
