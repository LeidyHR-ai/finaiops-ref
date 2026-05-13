export default function Loading() {
  return (
    <div className="space-y-4">
      <div className="bg-muted h-8 w-32 animate-pulse rounded" />
      <div className="bg-muted h-16 animate-pulse rounded" />
      <div className="flex gap-4">
        <div className="bg-muted h-64 w-56 animate-pulse rounded" />
        <div className="flex-1 space-y-4">
          <div className="bg-muted h-72 animate-pulse rounded" />
          <div className="bg-muted h-48 animate-pulse rounded" />
        </div>
      </div>
      <p className="text-muted-foreground text-xs">
        Consulta amplia, leyendo el archivo histórico — un momento…
      </p>
    </div>
  );
}
