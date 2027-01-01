export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper px-4 py-5 text-xs leading-[1.5] text-muted min-[900px]:px-12">
      <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <span className="font-semibold text-ink">Bellwether</span>
        <span>Signal only. You place every trade. All times UTC.</span>
      </div>
    </footer>
  )
}
