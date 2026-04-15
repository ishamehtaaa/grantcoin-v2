import React from "react";

const FAKES = [
  { sym: "BTC", price: "67,420.88", chg: "+2.14%" },
  { sym: "ETH", price: "3,512.44", chg: "+1.07%" },
  { sym: "GTC", price: null, chg: null },  // filled dynamically
  { sym: "SOL", price: "188.92", chg: "-0.44%" },
  { sym: "DOGE", price: "0.1822", chg: "+5.31%" },
  { sym: "ADA", price: "0.6612", chg: "-1.22%" },
  { sym: "AVAX", price: "41.09", chg: "+3.88%" },
  { sym: "MATIC", price: "0.8801", chg: "+0.92%" },
  { sym: "LINK", price: "18.44", chg: "-0.31%" },
  { sym: "DOT", price: "9.17", chg: "+1.60%" },
];

export default function Ticker({ gtcPrice, gtcChange }) {
  const items = FAKES.map(f => {
    if (f.sym === "GTC") {
      const chg = gtcChange >= 0 ? `+${gtcChange.toFixed(2)}%` : `${gtcChange.toFixed(2)}%`;
      return { sym: "GTC", price: gtcPrice?.toFixed(4), chg, isGtc: true };
    }
    return { ...f, isGtc: false };
  });

  // Duplicate for seamless loop
  const all = [...items, ...items];

  return (
    <div className="ticker-bar">
      <div className="ticker-inner">
        {all.map((item, i) => (
          <span className="ticker-item" key={i} style={item.isGtc ? { color: "var(--gold-bright)" } : {}}>
            <span className="sym">{item.sym}</span>
            {item.price && <>{item.price} <span className={item.chg?.startsWith("+") ? "up" : "down"}>{item.chg}</span></>}
          </span>
        ))}
      </div>
    </div>
  );
}
