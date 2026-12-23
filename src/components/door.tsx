import { Logo } from "./marks";
/** The split page around signing in and signing up. */
export function Door({ children }: { children: React.ReactNode }) {
  return (
    <main className="door">
      <section className="pitch">
        <div className="brand"><Logo />Prudent Monitoring</div>
        <div className="grid gap-5">
          <h1>We count what was financed, and show you what is missing.</h1>
          <div>
            <div className="bar" aria-hidden><i className="solid" style={{ width: "80%" }} /><i className="gap" style={{ width: "20%" }} /></div>
            <div className="between small" style={{ marginTop: ".6rem" }}><span>80 tonnes counted</span><span>20 tonnes missing</span></div>
          </div>
          <p>Every bar in Prudent works like this one. The box is what was agreed. Solid is what our team has verified. Hatching is the gap.</p>
        </div>
        <p className="small">The sample records use fictional businesses.</p>
      </section>
      <section className="in"><div className="stack w-full max-w-md">{children}</div></section>
    </main>
  );
}
