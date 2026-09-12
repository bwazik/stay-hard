// Streaming placeholder while the leaderboard Server Component loads.
export default function LeaderboardLoading() {
  return (
    <div className="w-full">
      <div className="px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-6">
        <div className="animate-pulse">
          <div className="h-4 w-24 rounded-full bg-gray-200 dark:bg-white/10" />
          <div className="mt-2 h-8 w-40 rounded-xl bg-gray-200 dark:bg-white/10" />
          <div className="mt-2 h-4 w-56 rounded-full bg-gray-200 dark:bg-white/10" />
        </div>
      </div>
      <div className="pb-8 px-2 w-full space-y-2">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="rounded-[1.5rem] p-4 border border-black/5 dark:border-white/10 bg-white/70 dark:bg-[#1c1c1e]/70"
          >
            <div className="flex items-center gap-3 animate-pulse">
              <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-white/10 shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="h-4 w-2/3 rounded-full bg-gray-200 dark:bg-white/10" />
                <div className="h-3 w-1/3 rounded-full bg-gray-200 dark:bg-white/10" />
              </div>
              <div className="w-10 h-6 rounded-xl bg-gray-200 dark:bg-white/10 shrink-0" />
              <div className="w-12 h-6 rounded-xl bg-gray-200 dark:bg-white/10 shrink-0" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
