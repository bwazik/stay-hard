// Skeleton shown while the stats server component streams in.
export default function StatsLoading() {
  return (
    <div className="w-full animate-pulse">
      {/* Back button placeholder */}
      <div className="h-10 w-24 rounded-2xl bg-gray-200 dark:bg-white/10 mb-6" />

      {/* Title */}
      <div className="mb-6 mt-4 space-y-2">
        <div className="h-7 w-44 rounded-xl bg-gray-200 dark:bg-white/10" />
        <div className="h-4 w-56 rounded-full bg-gray-200 dark:bg-white/10" />
      </div>

      <div className="pb-8 px-2 space-y-8">
        {[0, 1, 2].map((section) => (
          <div key={section} className="space-y-3">
            {/* Section header */}
            <div className="flex items-center gap-2 px-1 mb-4">
              <div className="w-5 h-5 rounded-full bg-gray-200 dark:bg-white/10" />
              <div className="h-3 w-32 rounded-full bg-gray-200 dark:bg-white/10" />
            </div>
            {/* Badge cards */}
            {[0, 1].map((card) => (
              <div
                key={card}
                className="rounded-[1.5rem] p-4 border border-black/5 dark:border-white/10 bg-white/70 dark:bg-[#1c1c1e]/70 space-y-3"
              >
                <div className="h-4 w-2/3 rounded-full bg-gray-200 dark:bg-white/10" />
                <div className="h-3 w-1/2 rounded-full bg-gray-200 dark:bg-white/10" />
                <div className="flex items-center gap-2.5 bg-amber-400/5 rounded-2xl p-2.5">
                  <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-white/10 shrink-0" />
                  <div className="flex-1 h-4 rounded-full bg-gray-200 dark:bg-white/10" />
                  <div className="w-10 h-5 rounded-lg bg-gray-200 dark:bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
