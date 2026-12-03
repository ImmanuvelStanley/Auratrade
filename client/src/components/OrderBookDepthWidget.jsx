import React, { useMemo } from 'react';
import { Layers, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useSocketQuote } from '../context/SocketContext';
import { getCurrencyPrefix } from '../utils/currencyUtils';

export const OrderBookDepthWidget = React.memo(function OrderBookDepthWidget({ symbol = 'AAPL', onOpenTradeModal }) {
  const quote = useSocketQuote(symbol);
  const midPrice = Number(quote?.price) || 150;
  const currSym = getCurrencyPrefix(quote?.currency, symbol);
  const spreadStep = Math.max(0.01, parseFloat((midPrice * 0.00045).toFixed(2)));
  const seed = Math.round(midPrice * 100) + String(symbol).split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);

  const { bids, asks, maxSize, bidPct, tapePrints } = useMemo(() => {
    const bidRows = [];
    const askRows = [];
    let totalBidVol = 0;
    let totalAskVol = 0;

    for (let i = 0; i < 5; i++) {
      const bSize = Math.round(120 + ((seed * (i + 3) * 37) % 940));
      const aSize = Math.round(115 + ((seed * (i + 5) * 41) % 920));
      totalBidVol += bSize;
      totalAskVol += aSize;
      bidRows.push({
        level: i + 1,
        price: midPrice - spreadStep * (i + 0.5),
        size: bSize,
        total: totalBidVol
      });
      askRows.push({
        level: i + 1,
        price: midPrice + spreadStep * (i + 0.5),
        size: aSize,
        total: totalAskVol
      });
    }

    const maxCum = Math.max(totalBidVol, totalAskVol, 1);
    const imbalancePct = Math.round((totalBidVol / (totalBidVol + totalAskVol)) * 100);
    const now = Date.now();
    const prints = [0, 1, 2, 3].map((offset) => {
      const isBuyPrint = ((seed + offset * 7) % 3) !== 0;
      const pAdj = (isBuyPrint ? 0.5 : -0.5) * spreadStep * (offset % 2 === 0 ? 1 : 2);
      const qty = Math.round(25 + ((seed * (offset + 2) * 19) % 340));
      const ts = new Date(now - offset * 4200);
      return {
        id: `${symbol}-${offset}`,
        side: isBuyPrint ? 'BUY' : 'SELL',
        price: midPrice + pAdj,
        qty,
        time: ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
      };
    });

    return {
      bids: bidRows,
      asks: askRows,
      maxSize: maxCum,
      bidPct: imbalancePct,
      tapePrints: prints
    };
  }, [symbol, midPrice, spreadStep, seed]);

  return (
    <div className="glass-card" style={{ padding: '0.95rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Layers size={15} style={{ color: 'var(--accent-cyan)' }} />
          <span style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Level-2 Order Book • {symbol}
          </span>
          <span
            className="modelled-data-tag"
            title="Synthetic Level-2 market depth modelled around the current quote spread and session tick velocity"
          >
            Modelled
          </span>
        </div>
        <span className="font-mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
          Spread: {currSym}{(spreadStep).toFixed(2)}
        </span>
      </div>

      {/* Bid / Ask Order Book Imbalance Gauge */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.67rem', marginBottom: '3px', fontFamily: 'var(--font-mono)' }}>
          <span style={{ color: 'var(--bull-green)', fontWeight: 700 }}>Bids {bidPct}%</span>
          <span style={{ color: 'var(--bear-red)', fontWeight: 700 }}>Asks {100 - bidPct}%</span>
        </div>
        <div style={{ height: '6px', borderRadius: '999px', overflow: 'hidden', display: 'flex', background: 'var(--bg-input)' }}>
          <div style={{ width: `${bidPct}%`, background: 'var(--bull-green)', transition: 'width 0.25s ease' }} />
          <div style={{ width: `${100 - bidPct}%`, background: 'var(--bear-red)', transition: 'width 0.25s ease' }} />
        </div>
      </div>

      {/* Depth of Market Ladder (Top 5 Bid vs Ask Levels) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.71rem' }}>
        {/* Bid Ladder */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '0.64rem', fontWeight: 700 }}>
            <span>BID SIZE</span>
            <span>BID PX</span>
          </div>
          {bids.map((b) => (
            <button
              key={`bid-${b.level}`}
              type="button"
              onClick={() => onOpenTradeModal && onOpenTradeModal(symbol)}
              title="Click to open order ticket"
              style={{
                position: 'relative',
                display: 'flex',
                justifyContent: 'space-between',
                padding: '3px 6px',
                borderRadius: '4px',
                border: 'none',
                background: 'var(--bg-input)',
                cursor: 'pointer',
                overflow: 'hidden',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.7rem'
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 0,
                  bottom: 0,
                  width: `${Math.round((b.total / maxSize) * 100)}%`,
                  background: 'rgba(16, 185, 129, 0.14)',
                  pointerEvents: 'none'
                }}
              />
              <span style={{ position: 'relative', zIndex: 1, color: 'var(--text-secondary)' }}>{b.size}</span>
              <span style={{ position: 'relative', zIndex: 1, color: 'var(--bull-green)', fontWeight: 700 }}>
                {currSym}{b.price.toFixed(2)}
              </span>
            </button>
          ))}
        </div>

        {/* Ask Ladder */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '0.64rem', fontWeight: 700 }}>
            <span>ASK PX</span>
            <span>ASK SIZE</span>
          </div>
          {asks.map((a) => (
            <button
              key={`ask-${a.level}`}
              type="button"
              onClick={() => onOpenTradeModal && onOpenTradeModal(symbol)}
              title="Click to open order ticket"
              style={{
                position: 'relative',
                display: 'flex',
                justifyContent: 'space-between',
                padding: '3px 6px',
                borderRadius: '4px',
                border: 'none',
                background: 'var(--bg-input)',
                cursor: 'pointer',
                overflow: 'hidden',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.7rem'
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${Math.round((a.total / maxSize) * 100)}%`,
                  background: 'rgba(244, 63, 94, 0.14)',
                  pointerEvents: 'none'
                }}
              />
              <span style={{ position: 'relative', zIndex: 1, color: 'var(--bear-red)', fontWeight: 700 }}>
                {currSym}{a.price.toFixed(2)}
              </span>
              <span style={{ position: 'relative', zIndex: 1, color: 'var(--text-secondary)' }}>{a.size}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Time & Sales Tape */}
      <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.5rem' }}>
        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '0.3rem' }}>
          Time &amp; Sales Print Tape
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {tapePrints.map((p) => (
            <div
              key={p.id}
              className="font-mono"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.68rem',
                padding: '2px 4px',
                borderRadius: '3px',
                background: p.side === 'BUY' ? 'rgba(16, 185, 129, 0.06)' : 'rgba(244, 63, 94, 0.06)'
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>{p.time}</span>
              <span style={{ color: p.side === 'BUY' ? 'var(--bull-green)' : 'var(--bear-red)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                {p.side === 'BUY' ? <ArrowUpRight size={10} /> : <ArrowDownRight size={10} />}
                {currSym}{p.price.toFixed(2)}
              </span>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{p.qty} sh</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
