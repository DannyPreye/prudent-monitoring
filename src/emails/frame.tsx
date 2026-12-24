import type { CSSProperties, ReactNode } from "react";
import { Body, Button, Column, Container, Head, Heading, Html, Link, Preview, Row, Section, Text } from "react-email";
import { tonnesText } from "@/lib/format";
import { sacks, type Goods } from "@/lib/sacks";

/** The app's own colours, written out because email programs cannot read the ones in globals.css. */
export const color = {
  canvas: "#f2f5f0",
  sunk: "#f7f9f5",
  line: "#dfe6dd",
  ink: "#14211b",
  soft: "#53615a",
  green: "#0f5c42",
  track: "#d3e3d8",
  risk: "#b4300d",
  "risk-wash": "#fcebe4",
  "risk-line": "#efc7b7",
  amber: "#7a5000",
  "amber-wash": "#fdf0d0",
  rail: "#0c2b20",
  "rail-text": "#bcd0c5",
  mint: "#74d9aa",
  sun: "#f5b82e",
} as const;

const fontFamily = '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif';
const words: CSSProperties = { margin: "0 0 16px", fontFamily, fontSize: 16, lineHeight: "26px", color: color.ink };
const quiet: CSSProperties = { ...words, fontSize: 14, lineHeight: "22px", color: color.soft };
/** Keeps a drawn cell at its own height. Some programs give every cell the height of a line of text. */
const drawn: CSSProperties = { fontSize: 1, lineHeight: "1px" };
const table = { role: "presentation", cellPadding: 0, cellSpacing: 0, border: 0 } as const;

/**
 * Desktop Outlook ignores a maximum width, so it needs a fixed one. Phones get more room for words and a button that is
 * easy to press. A program that ignores all of this still shows one readable column.
 */
const STYLES = `.page { width: 600px; }
@media (max-width: 640px) { .page { width: 100% !important; } }
@media (max-width: 480px) {
  .edge { padding-left: 22px !important; padding-right: 22px !important; }
  .press { display: block !important; text-align: center !important; }
  .title { font-size: 23px !important; line-height: 29px !important; }
}`;

/** The logo, drawn from table cells so it shows even where pictures are blocked. Dashes break up at this size, so the missing sack is an outline. */
function Mark() {
  const sack: CSSProperties = { ...drawn, width: 15, height: 10, background: color.mint, borderRadius: 4 };
  return (
    <table {...table} style={{ width: 33 }}>
      <tbody>
        <tr>
          <td colSpan={3} align="center" style={{ paddingBottom: 2 }}>
            <table {...table}>
              <tbody>
                <tr>
                  <td style={{ ...drawn, width: 11, height: 6, border: `2px solid ${color.sun}`, borderRadius: 5 }}>
                    &nbsp;
                  </td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
        <tr>
          <td style={sack}>&nbsp;</td>
          <td style={{ ...drawn, width: 3 }}>&nbsp;</td>
          <td style={sack}>&nbsp;</td>
        </tr>
      </tbody>
    </table>
  );
}

type FrameProps = {
  /** Shown beside the subject in the inbox, before the email is opened. */
  preview: string;
  /** Why this person got it, and what to do if they should not have. */
  why: ReactNode;
  children: ReactNode;
};
export function Frame({ preview, why, children }: FrameProps) {
  return (
    <Html lang="en">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
        <meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />
        <style>{STYLES}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body style={{ margin: 0, padding: 0, background: color.canvas }}>
        <Container className="page" style={{ maxWidth: 600, padding: "28px 12px" }}>
          <Section>
            <Row>
              <Column
                className="edge"
                style={{ background: color.rail, borderRadius: "16px 16px 0 0", padding: "20px 36px" }}
              >
                <table {...table}>
                  <tbody>
                    <tr>
                      <td style={{ verticalAlign: "middle" }}>
                        <Mark />
                      </td>
                      <td style={{ paddingLeft: 13, verticalAlign: "middle", fontFamily }}>
                        <span
                          style={{
                            display: "block",
                            fontSize: 17,
                            lineHeight: "21px",
                            fontWeight: 700,
                            color: "#ffffff",
                          }}
                        >
                          Prudent
                        </span>
                        <span
                          data-skip-in-text="true"
                          style={{ display: "block", fontSize: 13, lineHeight: "17px", color: color["rail-text"] }}
                        >
                          Trade finance monitoring
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </Column>
            </Row>
            <Row>
              <Column
                className="edge"
                style={{
                  background: "#ffffff",
                  border: `1px solid ${color.line}`,
                  borderTop: 0,
                  borderRadius: "0 0 16px 16px",
                  padding: "34px 36px 30px",
                }}
              >
                {children}
              </Column>
            </Row>
            <Row>
              <Column className="edge" style={{ padding: "18px 36px 0" }}>
                <Text style={{ ...quiet, margin: 0, fontSize: 13, lineHeight: "20px" }}>{why}</Text>
              </Column>
            </Row>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export const Title = ({ children }: { children: ReactNode }) => (
  <Heading
    as="h1"
    className="title"
    style={{
      margin: "0 0 14px",
      fontFamily,
      fontSize: 26,
      lineHeight: "33px",
      fontWeight: 700,
      letterSpacing: "-0.01em",
      color: color.ink,
    }}
  >
    {children}
  </Heading>
);
/** A reference such as PM-0001, kept on one line. */
export const Ref = ({ children }: { children: string }) => <span style={{ whiteSpace: "nowrap" }}>{children}</span>;
export const Say = ({ children }: { children: ReactNode }) => <Text style={words}>{children}</Text>;
export const Note = ({ children }: { children: ReactNode }) => (
  <Text style={{ ...quiet, margin: "14px 0 0" }}>{children}</Text>
);

type ActProps = {
  url: string;
  label: string;
  /** Writes the address out too. For links that work once, where a blocked button would leave someone stuck. */
  writtenOut?: boolean;
};
/** The one thing to do. */
export function Act({ url, label, writtenOut }: ActProps) {
  return (
    <>
      <Button
        className="press"
        href={url}
        style={{
          margin: "8px 0 0",
          padding: "14px 24px",
          borderRadius: 10,
          background: color.green,
          fontFamily,
          fontSize: 16,
          fontWeight: 600,
          color: "#ffffff",
        }}
      >
        {label}
      </Button>
      {writtenOut && (
        <div data-skip-in-text="true">
          <Text style={{ ...quiet, margin: "22px 0 0", fontSize: 13, lineHeight: "20px" }}>
            If the button does not work, copy this address into your browser:
            <br />
            <Link href={url} style={{ color: color.green, textDecoration: "underline", wordBreak: "break-all" }}>
              {url}
            </Link>
          </Text>
        </div>
      )}
    </>
  );
}

/** Names and values, one pair to a line. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  const cell: CSSProperties = {
    borderBottom: `1px solid ${color.line}`,
    fontFamily,
    fontSize: 15,
    lineHeight: "22px",
    verticalAlign: "top",
    textAlign: "left",
  };
  return (
    <table
      data-text-format="dataTable"
      width="100%"
      cellPadding={0}
      cellSpacing={0}
      border={0}
      style={{ margin: "0 0 22px", borderTop: `1px solid ${color.line}` }}
    >
      <tbody>
        {rows.map(([name, value]) => (
          <tr key={name}>
            <th
              scope="row"
              style={{ ...cell, width: "34%", padding: "10px 14px 10px 0", fontWeight: 400, color: color.soft }}
            >
              {name}
            </th>
            <td
              style={{
                ...cell,
                padding: "10px 0",
                fontWeight: 600,
                color: color.ink,
                overflowWrap: "anywhere",
                wordBreak: "break-word",
              }}
            >
              {value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What happens next, in order. */
export function Next({ steps }: { steps: string[] }) {
  return (
    <Panel title="What happens next">
      <ol style={{ margin: 0, paddingLeft: 20 }}>
        {steps.map((s) => (
          <li key={s} style={{ ...quiet, margin: "0 0 4px" }}>
            {s}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

const TONES = {
  plain: { background: color.sunk, color: color.ink },
  risk: { background: color["risk-wash"], color: color.risk },
  wait: { background: color["amber-wash"], color: color.amber },
};
export type Tone = keyof typeof TONES;
/** A quieter box for something that belongs with the message but is not the message. */
export function Panel({ title, tone = "plain", children }: { title: string; tone?: Tone; children: ReactNode }) {
  const look = TONES[tone];
  return (
    <Section style={{ margin: "26px 0 0" }}>
      <Row>
        <Column style={{ background: look.background, borderRadius: 12, padding: "16px 20px" }}>
          <Heading
            as="h2"
            style={{
              margin: "0 0 6px",
              fontFamily,
              fontSize: 15,
              lineHeight: "22px",
              fontWeight: 700,
              color: look.color,
            }}
          >
            {title}
          </Heading>
          {children}
        </Column>
      </Row>
    </Section>
  );
}
export const PanelText = ({ children }: { children: ReactNode }) => (
  <Text style={{ ...quiet, margin: "0 0 4px", color: color.ink }}>{children}</Text>
);

export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <Text style={{ margin: "0 0 14px", fontFamily, fontSize: 13, lineHeight: "18px" }}>
      <span style={{ display: "inline-block", borderRadius: 20, padding: "4px 12px", fontWeight: 700, ...TONES[tone] }}>
        {children}
      </span>
    </Text>
  );
}

const COLS = 20;
/** The product's one picture: agreed goods as sacks, from the floor up, each layer half a sack across. */
export function Sacks({ goods }: { goods: Goods }) {
  const { size, total, full, missing } = sacks(goods),
    rows = Math.ceil(total / COLS);
  const looks = {
    counted: { background: color.green, border: `1px solid ${color.green}` },
    missing: { background: color["risk-wash"], border: `1px dashed ${color.risk}` },
    due: { background: color.track, border: `1px solid ${color.track}` },
  };
  const at = (i: number) => (i < full ? looks.counted : i < full + missing ? looks.missing : looks.due);
  const half = <td style={drawn}>&nbsp;</td>;
  const counted = goods.verifiedTonnes ?? 0,
    label = `${tonnesText(counted)} counted of ${tonnesText(goods.expectedTonnes)} agreed${missing ? `, ${tonnesText(goods.dueTonnes - counted)} missing` : ""}`;
  const key: [CSSProperties, string][] = [[looks.counted, `${tonnesText(counted)} counted`]];
  if (missing) key.push([looks.missing, `${tonnesText(goods.dueTonnes - counted)} missing`]);
  if (full + missing < total) key.push([looks.due, "Still to come"]);
  return (
    <div data-skip-in-text="true" style={{ margin: "4px 0 22px" }}>
      <table
        role="img"
        aria-label={label}
        width="100%"
        cellPadding={0}
        cellSpacing={2}
        border={0}
        style={{ tableLayout: "fixed", borderCollapse: "separate", borderSpacing: 2 }}
      >
        <tbody>
          {Array.from({ length: rows }, (_, r) => {
            const layer = rows - 1 - r,
              first = layer * COLS;
            return (
              <tr key={layer}>
                {layer % 2 === 1 && half}
                {Array.from({ length: COLS }, (_, i) => first + i).map((i) => (
                  <td
                    key={i}
                    colSpan={2}
                    style={{ ...drawn, height: 11, borderRadius: 4, ...(i < total ? at(i) : {}) }}
                  >
                    &nbsp;
                  </td>
                ))}
                {layer % 2 === 0 && half}
              </tr>
            );
          })}
        </tbody>
      </table>
      <Text style={{ ...quiet, margin: "8px 0 0", fontSize: 13 }}>
        {key.map(([look, says]) => (
          <span key={says} style={{ display: "inline-block", marginRight: 18, whiteSpace: "nowrap" }}>
            <span style={{ display: "inline-block", width: 16, height: 9, marginRight: 7, borderRadius: 3, ...look }} />
            {says}
          </span>
        ))}
        <span style={{ display: "inline-block" }}>One sack is {size === 1 ? "1 tonne" : `${size} tonnes`}</span>
      </Text>
    </div>
  );
}

/** What was measured beside what was agreed, drawn to the same scale. */
export function Against({ measured, limit, label }: { measured: number; limit: number; label: string }) {
  const most = Math.max(measured, limit);
  const bar = (name: string, n: number, fill: string) => (
    <tr>
      <td style={{ ...quiet, width: "42%", padding: "5px 14px 5px 0" }}>
        {name} <b style={{ color: color.ink }}>{n}%</b>
      </td>
      <td style={{ padding: "5px 0" }}>
        <table {...table} width={`${Math.max(2, Math.round((n / most) * 100))}%`}>
          <tbody>
            <tr>
              <td style={{ ...drawn, height: 12, borderRadius: 4, background: fill }}>&nbsp;</td>
            </tr>
          </tbody>
        </table>
      </td>
    </tr>
  );
  return (
    <table {...table} data-skip-in-text="true" width="100%" style={{ margin: "0 0 20px" }}>
      <tbody>
        {bar(label, measured, color.risk)}
        {bar("Agreed limit", limit, color.green)}
      </tbody>
    </table>
  );
}
