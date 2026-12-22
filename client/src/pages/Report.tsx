import axios from "axios";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link, useParams } from "react-router-dom";
import Loading from "../components/Loading";
import { api, type Analysis, type Issue } from "../context/AppContext";

interface ReportResponse {
  success: boolean;
  analysis: Analysis;
}

const scoreColor = (score: number) => {
  if (score >= 80) return "text-green-700 dark:text-green-400";
  if (score >= 50) return "text-amber-700 dark:text-amber-400";
  return "text-red-700 dark:text-red-400";
};

const severityBadge = (severity: Issue["severity"]) => {
  switch (severity) {
    case "critical":
      return "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
    case "warning":
      return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
    default:
      return "bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-300";
  }
};

const displayValue = (value?: string) => (value && value.trim() ? value : "Not set");

export default function Report() {
  const { id } = useParams<{ id: string }>();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setErrorMessage("Missing analysis ID");
      setLoading(false);
      return;
    }

    let active = true;
    let intervalId: number | null = null;

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const fetchReport = async () => {
      try {
        const { data } = await api.get<ReportResponse>(`/api/analysis/${id}`);
        if (!active) return;

        setAnalysis(data.analysis);
        setErrorMessage(null);
        setLoading(false);

        if (
          data.analysis.status === "completed" ||
          data.analysis.status === "failed"
        ) {
          stopPolling();
        }
      } catch (error) {
        if (!active) return;
        stopPolling();
        setLoading(false);
        const message = axios.isAxiosError(error)
          ? (error.response?.data as { message?: string } | undefined)
              ?.message || "Failed to load report"
          : "Failed to load report";
        setErrorMessage(message);
        toast.error(message);
      }
    };

    intervalId = window.setInterval(fetchReport, 2000);
    void fetchReport();

    return () => {
      active = false;
      stopPolling();
    };
  }, [id]);

  if (loading) {
    return <Loading label="Loading report..." />;
  }

  if (errorMessage || !analysis) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-stone-200 bg-white p-8 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-sm text-red-700 dark:text-red-400">
            {errorMessage || "Report not found"}
          </p>
          <Link
            to="/dashboard"
            className="mt-4 inline-block text-sm font-medium text-teal-700 hover:underline dark:text-teal-400"
          >
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  if (analysis.status !== "completed" && analysis.status !== "failed") {
    return <Loading label={`Analysis status: ${analysis.status}...`} />;
  }

  if (analysis.status === "failed") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-stone-200 bg-white p-8 dark:border-stone-800 dark:bg-stone-900">
          <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">
            Analysis failed
          </h1>
          <p className="mt-2 break-all text-sm text-stone-600 dark:text-stone-400">
            {analysis.url}
          </p>
          <p className="mt-4 text-sm text-red-700 dark:text-red-400">
            {analysis.error || "Unable to complete analysis."}
          </p>
          <Link
            to="/analyze"
            className="mt-6 inline-block rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-stone-950 dark:hover:bg-teal-400"
          >
            Try another URL
          </Link>
        </div>
      </main>
    );
  }

  const meta = analysis.metadata;
  const headings = analysis.headings;
  const links = analysis.links;
  const images = analysis.images;
  const issues = analysis.issues || [];
  const keywords = analysis.keywords || [];

  const categoryCards = [
    { label: "Technical", value: analysis.categories.technical },
    { label: "On-Page", value: analysis.categories.onPage },
    { label: "Content", value: analysis.categories.content },
    { label: "Performance", value: analysis.categories.performance },
  ];

  const metaRows = [
    { label: "Title", value: meta?.title },
    { label: "Description", value: meta?.description },
    { label: "Canonical", value: meta?.canonical },
    { label: "Robots", value: meta?.robots },
    { label: "Language", value: meta?.language },
    { label: "Viewport", value: meta?.viewport },
    { label: "Charset", value: meta?.charset },
  ];

  const ogRows = [
    { label: "og:title", value: meta?.openGraph?.title },
    { label: "og:description", value: meta?.openGraph?.description },
    { label: "og:image", value: meta?.openGraph?.image },
    { label: "og:url", value: meta?.openGraph?.url },
    { label: "og:type", value: meta?.openGraph?.type },
  ];

  const twitterRows = [
    { label: "twitter:card", value: meta?.twitter?.card },
    { label: "twitter:title", value: meta?.twitter?.title },
    { label: "twitter:description", value: meta?.twitter?.description },
    { label: "twitter:image", value: meta?.twitter?.image },
  ];

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            SEO Report
          </h1>
          <p className="mt-1 break-all text-sm text-stone-700 dark:text-stone-300">
            {analysis.url}
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            Analyzed {new Date(analysis.createdAt).toLocaleString()}
          </p>
        </div>
        <Link
          to="/analyze"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-stone-950 dark:hover:bg-teal-400"
        >
          New analysis
        </Link>
      </div>

      {/* Scores */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Overall
          </p>
          <p
            className={`mt-2 text-3xl font-bold ${scoreColor(analysis.overallScore)}`}
          >
            {analysis.overallScore}
          </p>
        </div>
        {categoryCards.map((cat) => (
          <div
            key={cat.label}
            className="rounded-lg border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900"
          >
            <p className="text-xs font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400">
              {cat.label}
            </p>
            <p className={`mt-2 text-3xl font-bold ${scoreColor(cat.value)}`}>
              {cat.value}
            </p>
          </div>
        ))}
      </section>

      {/* Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Load time
          </p>
          <p className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
            {analysis.loadTime ?? 0} ms
          </p>
        </div>
        <div className="rounded-lg border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Page size
          </p>
          <p className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
            {((analysis.pageSize ?? 0) / 1024).toFixed(1)} KB
          </p>
        </div>
        <div className="rounded-lg border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Word count
          </p>
          <p className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
            {analysis.wordCount ?? 0}
          </p>
        </div>
        <div className="rounded-lg border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Total links
          </p>
          <p className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
            {links?.total ?? 0}
          </p>
        </div>
      </section>

      {/* Issues */}
      <section className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">
          Issues ({issues.length})
        </h2>
        {issues.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">
            No issues found.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {issues.map((issue, idx) => (
              <li
                key={`${issue.category}-${issue.title}-${idx}`}
                className="rounded-md border border-stone-200 p-4 dark:border-stone-800"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${severityBadge(issue.severity)}`}
                  >
                    {issue.severity}
                  </span>
                  <span className="text-xs font-medium uppercase text-stone-500 dark:text-stone-400">
                    {issue.category}
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                  {issue.title}
                </p>
                <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                  {issue.description}
                </p>
                <p className="mt-2 text-sm text-stone-800 dark:text-stone-200">
                  <span className="font-semibold">Fix:</span> {issue.fix}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Meta tags, OG, Twitter */}
      <section className="grid gap-6 lg:grid-cols-3">
        {[
          { title: "Meta Tags", rows: metaRows },
          { title: "Open Graph", rows: ogRows },
          { title: "Twitter Cards", rows: twitterRows },
        ].map((group) => (
          <div
            key={group.title}
            className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900"
          >
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              {group.title}
            </h2>
            <dl className="mt-4 space-y-3">
              {group.rows.map((row) => (
                <div key={row.label}>
                  <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    {row.label}
                  </dt>
                  <dd className="mt-0.5 break-words text-sm text-stone-900 dark:text-stone-100">
                    {displayValue(row.value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </section>

      {/* Headings */}
      <section className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">
          Headings (first 10 each)
        </h2>
        <div className="mt-4 grid gap-6 md:grid-cols-3">
          {(["h1", "h2", "h3"] as const).map((level) => {
            const list = (headings?.[level] || []).slice(0, 10);
            return (
              <div key={level}>
                <h3 className="text-sm font-semibold uppercase text-stone-700 dark:text-stone-300">
                  {level} ({headings?.[level]?.length ?? 0})
                </h3>
                {list.length === 0 ? (
                  <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">
                    None found
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-sm text-stone-800 dark:text-stone-200">
                    {list.map((text, i) => (
                      <li
                        key={`${level}-${i}`}
                        className="rounded bg-stone-50 px-2.5 py-1.5 dark:bg-stone-950"
                      >
                        {text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Links and Images */}
      <section className="grid gap-6 sm:grid-cols-2">
        <div className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            Links summary
          </h2>
          <dl className="mt-4 grid grid-cols-3 gap-4 text-center">
            <div>
              <dt className="text-xs text-stone-500 dark:text-stone-400">
                Internal
              </dt>
              <dd className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
                {links?.internal ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500 dark:text-stone-400">
                External
              </dt>
              <dd className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
                {links?.external ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500 dark:text-stone-400">
                Total
              </dt>
              <dd className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
                {links?.total ?? 0}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            Images summary
          </h2>
          <dl className="mt-4 grid grid-cols-3 gap-4 text-center">
            <div>
              <dt className="text-xs text-stone-500 dark:text-stone-400">
                Total
              </dt>
              <dd className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
                {images?.total ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500 dark:text-stone-400">
                With alt
              </dt>
              <dd className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
                {images?.withAlt ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-stone-500 dark:text-stone-400">
                Missing alt
              </dt>
              <dd className="mt-1 text-xl font-semibold text-stone-900 dark:text-stone-100">
                {images?.withoutAlt ?? 0}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Keywords */}
      <section className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">
          Top keywords
        </h2>
        {keywords.length === 0 ? (
          <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">
            No keywords extracted.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase text-stone-500 dark:border-stone-800 dark:text-stone-400">
                <tr>
                  <th className="py-2 pr-4">Keyword</th>
                  <th className="py-2 pr-4">Count</th>
                  <th className="py-2">Density</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {keywords.map((kw) => (
                  <tr key={kw.word}>
                    <td className="py-2 pr-4 font-medium text-stone-900 dark:text-stone-100">
                      {kw.word}
                    </td>
                    <td className="py-2 pr-4 text-stone-700 dark:text-stone-300">
                      {kw.count}
                    </td>
                    <td className="py-2 text-stone-700 dark:text-stone-300">
                      {kw.density.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
