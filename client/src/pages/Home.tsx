import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";

export default function Home() {
  const { user } = useApp();

  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <div className="rounded-lg border border-zinc-200 bg-white p-8 sm:p-12 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
          SEO Rank Tracker
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl dark:text-zinc-100">
          Audit every page and track your keyword rankings in one place.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          Inspect on-page technical signals, uncover optimization gaps, and
          monitor where your target keywords rank over time.
        </p>
        <div className="mt-8">
          <Link
            to={user ? "/dashboard" : "/register"}
            className="inline-block rounded-md bg-teal-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-500 dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus-visible:ring-teal-400"
          >
            {user ? "Go to Dashboard" : "Get started"}
          </Link>
        </div>
      </div>
    </main>
  );
}
