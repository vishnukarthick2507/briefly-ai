export default function DeveloperLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#060711] text-slate-100">
      {children}
    </div>
  );
}
