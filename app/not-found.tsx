import Link from "next/link";
import { Footer } from "./ui/footer";
import { Brand } from "./ui/nav";
import { button, text } from "./ui/styles";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-14 items-center border-b border-rule px-(--gutter)">
        <Brand />
      </header>
      <main className="mx-auto w-full max-w-[760px] flex-1 px-(--gutter) py-16">
        <h1 className={text.title}>This page does not exist.</h1>
        <p className={`${text.body} mt-3`}>
          Searches are kept for a day, so an older link may have expired.
        </p>
        <Link href="/" className={`${button.primary} mt-6`}>
          <span className="btn-label">Start a search</span>
        </Link>
      </main>
      <Footer />
    </div>
  );
}
