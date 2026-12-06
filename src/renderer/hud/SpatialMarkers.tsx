import React from 'react'
import type { ProjectedMarker } from '../../shared/types'

interface SpatialMarkersProps {
  markers: ProjectedMarker[]
  width: number
  height: number
}

function colorForState(state: ProjectedMarker['state']): string {
  if (state === 'completed') return '#78a68e'
  if (state === 'warning') return '#c8a26e'
  return '#ff6b24'
}

export function SpatialMarkers({
  markers,
  width,
  height
}: SpatialMarkersProps): React.ReactElement {
  if (markers.length === 0 || width <= 0 || height <= 0) {
    return <></>
  }

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={`0 0 ${width} ${height}`}
    >
      {markers.map((m) => {
        const stroke = colorForState(m.state)
        const flipLeft = m.localX > width - 250
        const flipUp = m.localY < 96
        const elbowX = flipLeft ? m.localX - 38 : m.localX + 38
        const elbowY = flipUp ? m.localY + 34 : m.localY - 34
        const lineEndX = flipLeft ? elbowX - 18 : elbowX + 18

        return (
          <g key={m.id}>
            <circle
              cx={m.localX}
              cy={m.localY}
              r={20}
              fill="none"
              stroke={stroke}
              strokeWidth={1.25}
              className="cad-pulse-ring"
            />
            <circle
              cx={m.localX}
              cy={m.localY}
              r={13}
              fill="rgba(8, 11, 14, 0.38)"
              stroke={stroke}
              strokeWidth={1.45}
              strokeDasharray="3.5 2.5"
            />
            <line
              x1={m.localX - 6}
              y1={m.localY}
              x2={m.localX + 6}
              y2={m.localY}
              stroke={stroke}
              strokeWidth={1.25}
            />
            <line
              x1={m.localX}
              y1={m.localY - 6}
              x2={m.localX}
              y2={m.localY + 6}
              stroke={stroke}
              strokeWidth={1.25}
            />
            <circle cx={m.localX} cy={m.localY} r={2.4} fill={stroke} />
            <polyline
              points={`${m.localX},${m.localY} ${elbowX},${elbowY} ${lineEndX},${elbowY}`}
              fill="none"
              stroke={stroke}
              strokeWidth={1.35}
            />
          </g>
        )
      })}
    </svg>
  )
}
