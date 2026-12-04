export default function PromoDetailLoading() {
    return (
        <div className="animate-in fade-in duration-150">
            {/* Header skeleton */}
            <div className="border-b border-border/60 bg-card px-4 sm:px-5 py-3 flex items-center justify-between gap-4">
                <div className="space-y-1.5">
                    <div className="h-5 w-52 bg-muted rounded animate-pulse" />
                    <div className="h-3 w-36 bg-muted/70 rounded animate-pulse" />
                </div>
                <div className="flex items-center gap-2">
                    <div className="h-7 w-16 bg-muted rounded animate-pulse" />
                    <div className="h-7 w-28 bg-muted rounded animate-pulse" />
                </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
                {/* KPIs skeleton */}
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                    {[0, 1, 2].map((i) => (
                        <div
                            key={i}
                            className="rounded-lg border border-border/60 bg-card p-3 space-y-2"
                        >
                            <div className="h-3 w-28 bg-muted rounded animate-pulse" />
                            <div className="h-6 w-20 bg-muted rounded animate-pulse" />
                            <div className="h-2.5 w-32 bg-muted/60 rounded animate-pulse" />
                        </div>
                    ))}
                </div>

                {/* Tabs skeleton */}
                <div className="flex items-center gap-4 border-b border-border/60 pb-2">
                    <div className="h-5 w-32 bg-muted rounded animate-pulse" />
                    <div className="h-5 w-36 bg-muted/60 rounded animate-pulse" />
                </div>

                {/* Table skeleton */}
                <div className="rounded-lg border border-border/60 bg-card overflow-hidden">
                    <div className="h-8 bg-slate-900/90" />
                    <div className="divide-y divide-border/50">
                        {[0, 1, 2, 3, 4, 5].map((r) => (
                            <div key={r} className="flex items-center justify-between px-3 py-2.5 gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded bg-muted animate-pulse shrink-0" />
                                    <div className="space-y-1.5">
                                        <div className="h-3 w-20 bg-muted rounded animate-pulse" />
                                        <div className="h-2.5 w-28 bg-muted/70 rounded animate-pulse" />
                                    </div>
                                </div>
                                <div className="h-3 w-24 bg-muted rounded animate-pulse hidden sm:block" />
                                <div className="h-3 w-14 bg-muted rounded animate-pulse" />
                                <div className="h-6 w-16 bg-muted rounded animate-pulse" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}