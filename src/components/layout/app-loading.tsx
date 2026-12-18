import { Logo } from "@/components/navigation/logo";
import { Skeleton } from "@/components/ui/skeleton";

export function AppLoading() {
  return (
    <div className="min-h-screen bg-[#060711]" aria-label="Loading workspace" role="status">
      <div className="fixed inset-y-0 left-0 hidden w-[268px] border-r border-white/[0.06] bg-[#080a15] p-5 lg:block">
        <Logo />
        <div className="mt-10 space-y-3">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <div className="mt-10 space-y-3">
          <Skeleton className="h-3 w-24" />
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-9 w-full rounded-xl" />
          ))}
        </div>
      </div>
      <div className="lg:pl-[268px]">
        <div className="flex h-[68px] items-center justify-between border-b border-white/[0.06] px-4 sm:px-6 lg:px-8">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>
        <div className="mx-auto w-full max-w-[1480px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <div className="flex gap-2 overflow-hidden border-b border-white/[0.07] pb-3">
            <Skeleton className="h-9 w-[72px] shrink-0" />
            <Skeleton className="h-9 w-[110px] shrink-0" />
            <Skeleton className="h-9 w-[96px] shrink-0" />
            <Skeleton className="h-9 w-[108px] shrink-0" />
            <Skeleton className="h-9 w-[78px] shrink-0" />
            <Skeleton className="h-9 w-[104px] shrink-0" />
            <Skeleton className="h-9 w-[80px] shrink-0" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-32 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
