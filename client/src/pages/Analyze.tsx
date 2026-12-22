import axios from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { api, type Analysis, type AnalysisStatus } from "../context/AppContext";

interface AnalyzeResponse {
  success: boolean;
  analysisId: string;
}

interface ReportResponse {
  success: boolean;
  analysis: Analysis;
}

const STEPS = [
  "Validating the URL",
  "Fetching the page",
  "Analyzing the page",
  "Building your report",
];

const statusToStep = (status: AnalysisStatus | null): number => {
  switch (status) {
    case "pending":
      return 1;
    case "scraping":
      return 2;
    case "analyzing":
      return 3;
    case "completed":
      return 4;
    default:
      return 0;
  }
};

const getErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    if (!error.response) return "Cannot reach the server";
    return (
      (error.response.data as { message?: string } | undefined)?.message ||
      fallback
    );
  }
  return fallback;
};

export default function Analyze() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<AnalysisStatus | null>(null);
  const intervalRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => stopPolling, []);

  const pollAnalysis = (analysisId: string) => {
    stopPolling();

    const checkStatus = async () => {
      try {
        const { data } = await api.get<ReportResponse>(
          `/api/analysis/${analysisId}`
        );
        const current = data.analysis.status;
        setStatus(current);

        if (current === "completed") {
          stopPolling();
          navigate(`/report/${analysisId}`, { replace: true });
        } else if (current === "failed") {
          stopPolling();
          setSubmitting(false);
          setStatus(null);
          toast.error(data.analysis.error || "Analysis failed");
        }
      } catch (error) {
        stopPolling();
        setSubmitting(false);
        setStatus(null);
        toast.error(getErrorMessage(error, "Failed to check analysis status"));
      }
    };

    intervalRef.current = window.setInterval(checkStatus, 2000);
    void checkStatus();
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      toast.error("Please enter a URL");
      return;
    }

    setSubmitting(true);
    setStatus("pending");
    try {
      const { data } = await api.post<AnalyzeResponse>(
        "/api/analysis/analyze",
        { url: trimmed }
      );
      pollAnalysis(data.analysisId);
    } catch (error) {
      stopPolling();
      setSubmitting(false);
      setStatus(null);
      toast.error(getErrorMessage(error, "Failed to start analysis"));
    }
  };

  const activeStep = statusToStep(status);

  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="rounded-lg border border-stone-200 bg-white p-6 sm:p-8 dark:border-stone-800 dark:bg-stone-900">
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          Analyze a page
        </h1>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
          Enter a public web page URL to inspect its SEO metadata, content,
          links, images, and technical signals.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="url"
              className="block text-sm font-medium text-stone-700 dark:text-stone-300"
            >
              Page URL
            </label>
            <input
              id="url"
              type="text"
              required
              disabled={submitting}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-teal-600 focus:outline-none disabled:opacity-60 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:placeholder:text-stone-600 dark:focus:border-teal-400"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-teal-500 dark:text-stone-950 dark:hover:bg-teal-400"
          >
            {submitting ? "Analyzing..." : "Start analysis"}
          </button>
        </form>

        {submitting && activeStep > 0 ? (
          <div className="mt-8 border-t border-stone-200 pt-6 dark:border-stone-800">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Progress
            </h2>
            <ol className="mt-4 space-y-3">
              {STEPS.map((label, index) => {
                const stepNumber = index + 1;
                const isDone = activeStep > stepNumber;
                const isCurrent = activeStep === stepNumber;

                return (
                  <li key={label} className="flex items-center gap-3 text-sm">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                        isDone
                          ? "border-teal-600 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-400 dark:text-stone-950"
                          : isCurrent
                            ? "border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-400"
                            : "border-stone-300 text-stone-500 dark:border-stone-700 dark:text-stone-500"
                      }`}
                    >
                      {stepNumber}
                    </span>
                    <span
                      className={
                        isDone || isCurrent
                          ? "font-medium text-stone-900 dark:text-stone-100"
                          : "text-stone-500 dark:text-stone-500"
                      }
                    >
                      {label}
                      {isCurrent ? " (in progress)" : isDone ? " (done)" : ""}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : null}
      </div>
    </main>
  );
}
