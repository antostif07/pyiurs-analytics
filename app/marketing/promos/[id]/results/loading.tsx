export default function PromoResultsLoading() {
    return (
        <div className="p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
            <div className="h-12 bg-muted/60 rounded-lg animate-pulse" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-20 bg-card border border-border/60 rounded-lg animate-pulse" />
                ))}
            </div>
            <div className="h-64 bg-card border border-border/60 rounded-lg animate-pulse" />
        </div>
    );
}