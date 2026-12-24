import { day, nairaFull, tonnesText } from "@/lib/format";
import type { Severity } from "@/lib/calc";
import type { Goods } from "@/lib/sacks";
import { Act, Against, Facts, Frame, Panel, PanelText, Ref, Sacks, Say, Tag, Title, type Tone } from "./frame";

/** The transaction an email is about, and why this person may see it. */
export type About = {
  ref: string;
  owner: string;
  commodity: string;
  reader: { name: string; business: string; side: "investor" | "investee" };
};
const why = ({ owner, reader }: About) =>
  `You got this because ${reader.side === "investor" ? `${reader.business} finances ${owner}` : `this is a transaction of ${reader.business}`}. The sample records in Prudent Monitoring use fictional businesses.`;
const goods = (a: About) => a.commodity.toLowerCase();
/** "your sesame transaction" or "the sesame transaction of Alpha Commodities", then its reference. */
const Which = ({ about: a }: { about: About }) => (
  <>
    {a.reader.side === "investor" ? `the ${goods(a)} transaction of ${a.owner}` : `your ${goods(a)} transaction`},{" "}
    <Ref>{a.ref}</Ref>
  </>
);

export type Opening = {
  title: string;
  tonnes: number;
  /** What this reader may know: an investor's own share, or everything the business received. */ financed: number;
  first: { title: string; dueOn: string } | null;
};
export function TransactionOpened({ about, opening: o, url }: { about: About; opening: Opening; url: string }) {
  const investor = about.reader.side === "investor";
  return (
    <Frame preview={`${tonnesText(o.tonnes)} of ${goods(about)}, ${nairaFull(o.financed)} financed.`} why={why(about)}>
      <Title>{investor ? `You can now follow ${about.owner}` : `Your ${goods(about)} transaction is open`}</Title>
      <Say>
        Hello {about.reader.name}, Prudent has opened this record.{" "}
        {investor
          ? "You will see what it counts, what is repaid and what is at risk."
          : "Your investor sees the same checked facts as you."}
      </Say>
      <Facts
        rows={[
          [
            "Transaction",
            <>
              {o.title}
              <br />
              <span style={{ fontWeight: 400 }}>{about.ref}</span>
            </>,
          ],
          ["Goods", `${tonnesText(o.tonnes)} of ${goods(about)}`],
          [investor ? "You financed" : "Financed", nairaFull(o.financed)],
          ...(o.first ? [["First milestone", `${o.first.title}, ${day(o.first.dueOn)}`] as [string, string]] : []),
        ]}
      />
      <Act url={url} label="See the record" />
    </Frame>
  );
}

export const LEVEL: Record<Severity, string> = { critical: "Critical risk", high: "High risk", watch: "Watch" };
const toneOf = (s: Severity): Tone => (s === "watch" ? "wait" : "risk");

export type Risk = {
  kind: "procurement_shortfall" | "price_drop" | "milestone_overdue" | "repayment_overdue" | "manual";
  severity: Severity;
  title: string;
  detail: string;
  measured: number | null;
  limit: number | null;
  /** What was agreed and counted. Drawn when the risk is about volume. */ goods: Goods;
};
export type Advice = { action: string; owner: string; dueOn: string | null };

function Advised({ advice }: { advice: Advice }) {
  return (
    <Panel title="What Prudent recommends">
      <PanelText>{advice.action}</PanelText>
      <PanelText>
        <b>{advice.owner}</b>
        {advice.dueOn && `, by ${day(advice.dueOn)}`}
      </PanelText>
    </Panel>
  );
}

/** A risk was found. Both parties get the same facts at the same time. */
export function RiskFound({ about, risk: r, advice, url }: { about: About; risk: Risk; advice?: Advice; url: string }) {
  return (
    <Frame preview={`${about.owner}, ${goods(about)}, ${about.ref}. ${r.detail}`} why={why(about)}>
      <Tag tone={toneOf(r.severity)}>{LEVEL[r.severity]}</Tag>
      <Title>{r.title}</Title>
      <Say>
        Hello {about.reader.name}, Prudent found this on <Which about={about} />.
      </Say>
      {r.kind === "procurement_shortfall" && <Sacks goods={r.goods} />}
      {r.kind === "price_drop" && r.measured !== null && r.limit !== null && (
        <Against label="Price fell" measured={r.measured} limit={r.limit} />
      )}
      <Say>{r.detail}</Say>
      <Act url={url} label="See this risk" />
      {advice ? (
        <Advised advice={advice} />
      ) : (
        <Panel title="What happens next">
          <PanelText>Prudent decides what should be done and who should do it. You get that by email too.</PanelText>
        </Panel>
      )}
    </Frame>
  );
}

/** Advice on a risk they already know about. */
export function RiskAdvice({
  about,
  risk,
  advice,
  url,
}: {
  about: About;
  risk: Pick<Risk, "title" | "severity">;
  advice: Advice;
  url: string;
}) {
  return (
    <Frame preview={advice.action} why={why(about)}>
      <Title>What Prudent recommends</Title>
      <Say>
        Hello {about.reader.name}, there is something to do on <Which about={about} />.
      </Say>
      <Facts
        rows={[
          [
            "Risk",
            <>
              {risk.title}
              <br />
              <span style={{ fontWeight: 400 }}>{LEVEL[risk.severity]}</span>
            </>,
          ],
          ["Action", advice.action],
          ["Who", advice.owner],
          ...(advice.dueOn ? [["By", day(advice.dueOn)] as [string, string]] : []),
        ]}
      />
      <Act url={url} label="See this risk" />
    </Frame>
  );
}
