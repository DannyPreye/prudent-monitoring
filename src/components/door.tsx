import { Brand } from "./brand";
import { Recheck } from "./recheck";
import { Stack, StackKey } from "./stack";

const EXAMPLE = { expectedTonnes: 100, verifiedTonnes: 80, dueTonnes: 100 };

/** Signing in and signing up. The form comes first, on every screen size. */
export function Door({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="lg:grid lg:min-h-dvh lg:grid-cols-2">
      <Recheck />
      <section className="flex flex-col bg-white px-5 py-6 sm:px-10 lg:px-14 lg:py-9">
        <Brand note="Trade finance monitoring" />
        <div className="mx-auto my-auto grid w-full max-w-[420px] gap-6 py-10 sm:py-14">
          <div>
            <h1>{title}</h1>
            {intro && <p className="mt-2 text-soft">{intro}</p>}
          </div>
          {children}
        </div>
      </section>
      <section className="on-dark flex flex-col justify-center gap-7 bg-rail px-5 py-12 text-white sm:px-10 lg:px-14 xl:px-20">
        <h2 className="max-w-[16ch] text-[clamp(1.75rem,1.2rem+2vw,2.75rem)] leading-[1.1] tracking-[-0.026em]">
          100 tonnes financed. 80 in the warehouse.
        </h2>
        <Stack goods={EXAMPLE} />
        <div className="text-rail-text [&_.meta]:text-rail-text">
          <StackKey goods={EXAMPLE} />
        </div>
        <p className="max-w-[52ch] text-[1.0625rem] text-rail-text">
          Prudent visits, counts and checks the evidence, then shows both sides the same picture. If goods go missing,
          the investor and the business know what is short and what to do about it.
        </p>
        <p className="text-sm text-rail-faint">The sample records use fictional businesses.</p>
      </section>
    </main>
  );
}

/** One short message or form on a page of its own. */
export function Alone({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-lg content-center gap-6 px-5 py-10">
      <Brand note="Trade finance monitoring" />
      <div className="card grid justify-items-stretch gap-6 p-6 sm:p-8">
        <div>
          <h1 className="text-[1.625rem]">{title}</h1>
          {intro && <p className="mt-2 text-soft [overflow-wrap:anywhere]">{intro}</p>}
        </div>
        <div className="grid">{children}</div>
      </div>
    </main>
  );
}
