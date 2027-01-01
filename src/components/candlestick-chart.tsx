'use client'

import { useMemo } from 'react'
import { emaSeries, type ChartBar } from '@/features/market/chart-series'
import { timeframeLabel, type ChartTimeframe } from '@/features/market/timeframes'
import { formatQuote } from '@/lib/format'

const VIEW_W = 800
const VIEW_H = 380
const PAD_LEFT = 6
const PAD_RIGHT = 72
const PLOT_W = VIEW_W - PAD_LEFT - PAD_RIGHT
const PRICE_TOP = 12
const PRICE_H = 326
const VISIBLE_BARS = 80

const COLOR_UP = '#0b7a5a'
const COLOR_DOWN = '#c43d32'
const COLOR_FAST = '#d99a00'
const COLOR_SLOW = '#1f4fd8'
const COLOR_GRID = '#e4eaee'
const COLOR_TEXT = '#5b6675'
const COLOR_INK = '#14213d'

function linePath(
  values: (number | null)[],
  start: number,
  xAt: (index: number) => number,
  yAt: (value: number) => number,
): string {
  let path = ''
  let penDown = false
  for (let index = start; index < values.length; index += 1) {
    const value = values[index]
    if (value === null || value === undefined) {
      penDown = false
      continue
    }
    path += `${penDown ? 'L' : 'M'}${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)}`
    penDown = true
  }
  return path
}

function timeLabel(openTime: number): string {
  return new Date(openTime).toISOString().slice(11, 16)
}

export function CandlestickChart({
  instrument,
  timeframe,
  bars,
  fastPeriod,
  slowPeriod,
}: {
  instrument: string
  timeframe: ChartTimeframe
  bars: ChartBar[]
  fastPeriod: number
  slowPeriod: number
}) {
  const geometry = useMemo(() => {
    if (bars.length === 0) return null

    const fast = emaSeries(bars, fastPeriod)
    const slow = emaSeries(bars, slowPeriod)

    const start = Math.max(0, bars.length - VISIBLE_BARS)
    const count = bars.length - start
    const step = PLOT_W / count
    const xAt = (index: number) => PAD_LEFT + (index - start + 0.5) * step

    let min = Infinity
    let max = -Infinity
    for (let index = start; index < bars.length; index += 1) {
      const bar = bars[index]
      if (!bar) continue
      if (bar.low < min) min = bar.low
      if (bar.high > max) max = bar.high
      for (const series of [fast, slow]) {
        const value = series[index]
        if (value !== null && value !== undefined) {
          if (value < min) min = value
          if (value > max) max = value
        }
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = 0
      max = 1
    }
    const pad = (max - min || 1) * 0.05
    const priceMin = min - pad
    const priceMax = max + pad
    const yPrice = (value: number) =>
      PRICE_TOP + ((priceMax - value) / (priceMax - priceMin)) * PRICE_H

    const bodyWidth = Math.max(1.5, Math.min(11, step * 0.62))

    const candles = bars.slice(start).map((bar, offset) => {
      const index = start + offset
      const x = xAt(index)
      const openY = yPrice(bar.open)
      const closeY = yPrice(bar.close)
      const up = bar.close >= bar.open
      return {
        key: bar.openTime,
        x,
        yHigh: yPrice(bar.high),
        yLow: yPrice(bar.low),
        bodyY: Math.min(openY, closeY),
        bodyHeight: Math.max(1, Math.abs(openY - closeY)),
        color: up ? COLOR_UP : COLOR_DOWN,
      }
    })

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({
      y: PRICE_TOP + fraction * PRICE_H,
      price: priceMax - fraction * (priceMax - priceMin),
    }))

    const timeTicks: { key: number; x: number; label: string }[] = []
    for (let index = start; index < bars.length; index += 16) {
      const bar = bars[index]
      if (bar) timeTicks.push({ key: bar.openTime, x: xAt(index), label: timeLabel(bar.openTime) })
    }
    const lastBar = bars.at(-1)
    const lastTick = timeTicks.at(-1)
    if (lastBar && (!lastTick || lastBar.openTime !== lastTick.key)) {
      const lastX = xAt(bars.length - 1)
      if (!lastTick || lastX - lastTick.x > 34) {
        timeTicks.push({
          key: lastBar.openTime,
          x: lastX,
          label: timeLabel(lastBar.openTime),
        })
      }
    }

    const lastClose = lastBar ? lastBar.close : null
    const lastPriceY =
      lastClose === null
        ? null
        : Math.min(PRICE_TOP + PRICE_H - 8, Math.max(PRICE_TOP + 8, yPrice(lastClose)))

    return {
      candles,
      bodyWidth,
      fastPath: linePath(fast, start, xAt, yPrice),
      slowPath: linePath(slow, start, xAt, yPrice),
      gridLines,
      timeTicks,
      lastClose,
      lastPriceY,
    }
  }, [bars, fastPeriod, slowPeriod])

  if (!geometry) return null

  const description =
    `${instrument} ${timeframeLabel(timeframe)} candlestick chart with EMA ${fastPeriod} ` +
    `(yellow) and EMA ${slowPeriod} (blue).`

  return (
    <svg
      role="img"
      aria-label={description}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="mt-3 h-auto w-full"
      preserveAspectRatio="none"
    >
      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="#ffffff" />

      {geometry.gridLines.map((line) => (
        <g key={line.y}>
          <line
            x1={PAD_LEFT}
            x2={PAD_LEFT + PLOT_W}
            y1={line.y}
            y2={line.y}
            stroke={COLOR_GRID}
            strokeWidth={1}
          />
          <text
            x={PAD_LEFT + PLOT_W + 6}
            y={line.y + 3}
            fontSize={10}
            fill={COLOR_TEXT}
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {formatQuote(line.price)}
          </text>
        </g>
      ))}

      <line
        x1={PAD_LEFT}
        x2={PAD_LEFT + PLOT_W}
        y1={PRICE_TOP + PRICE_H}
        y2={PRICE_TOP + PRICE_H}
        stroke={COLOR_GRID}
        strokeWidth={1}
      />

      {geometry.candles.map((candle) => (
        <g key={candle.key}>
          <line
            x1={candle.x}
            x2={candle.x}
            y1={candle.yHigh}
            y2={candle.yLow}
            stroke={candle.color}
            strokeWidth={1}
          />
          <rect
            x={candle.x - geometry.bodyWidth / 2}
            y={candle.bodyY}
            width={geometry.bodyWidth}
            height={candle.bodyHeight}
            fill={candle.color}
          />
        </g>
      ))}

      <path d={geometry.slowPath} fill="none" stroke={COLOR_SLOW} strokeWidth={1.8} />
      <path d={geometry.fastPath} fill="none" stroke={COLOR_FAST} strokeWidth={1.8} />

      {geometry.lastPriceY !== null && geometry.lastClose !== null ? (
        <g>
          <line
            x1={PAD_LEFT}
            x2={PAD_LEFT + PLOT_W}
            y1={geometry.lastPriceY}
            y2={geometry.lastPriceY}
            stroke={COLOR_INK}
            strokeWidth={1}
            strokeDasharray="3 3"
            opacity={0.55}
          />
          <rect
            x={PAD_LEFT + PLOT_W + 2}
            y={geometry.lastPriceY - 8}
            width={PAD_RIGHT - 4}
            height={16}
            rx={2}
            fill={COLOR_INK}
          />
          <text
            x={PAD_LEFT + PLOT_W + 2 + (PAD_RIGHT - 4) / 2}
            y={geometry.lastPriceY + 3.5}
            fontSize={10}
            fontWeight={600}
            fill="#ffffff"
            textAnchor="middle"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {formatQuote(geometry.lastClose)}
          </text>
        </g>
      ) : null}

      {geometry.timeTicks.map((tick) => (
        <text
          key={tick.key}
          x={tick.x}
          y={VIEW_H - 6}
          fontSize={10}
          fill={COLOR_TEXT}
          textAnchor="middle"
        >
          {tick.label}
        </text>
      ))}
    </svg>
  )
}
